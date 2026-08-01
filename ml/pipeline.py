"""Reproducible, leakage-safe preparation and training utilities."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Iterable

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import average_precision_score, classification_report, precision_recall_fscore_support
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

TARGET = "flood_next_72h"
REQUIRED_COLUMNS = {"date", "district", "rainfall_1d_mm"}
MODEL_FEATURES = [
    "district", "basin", "month", "day_of_year", "monsoon_season_flag",
    "rainfall_1d_mm", "rainfall_3d_mm", "rainfall_7d_mm", "rainfall_14d_mm",
    "rainfall_30d_mm", "rainfall_3d_max_mm", "rainfall_7d_max_mm",
    "water_level_m", "water_level_change_1d_m", "water_level_change_3d_m",
    "water_level_above_warning_m", "water_level_above_danger_m",
    "area_km2", "mean_elevation_m", "mean_slope_deg", "river_density", "river_length_km",
]


class DataQualityError(ValueError):
    """Raised when a dataset is unsafe to use for model training."""


def _normalise_district(series: pd.Series) -> pd.Series:
    aliases = {
        "kamrup rural": "kamrup", "kamrup (rural)": "kamrup",
        "south salmara mankachar": "south salmara-mankachar",
        "karbi anglong": "karbi anglong east",
    }
    cleaned = series.astype("string").str.strip().str.lower().str.replace(r"\s+", " ", regex=True)
    return cleaned.replace(aliases)


def validate_raw_data(frame: pd.DataFrame) -> pd.DataFrame:
    """Validate raw district-day inputs without changing their values."""
    missing = REQUIRED_COLUMNS - set(frame.columns)
    if missing:
        raise DataQualityError(f"Missing required columns: {sorted(missing)}")
    checked = frame.copy()
    checked["date"] = pd.to_datetime(checked["date"], errors="coerce")
    checked["district"] = _normalise_district(checked["district"])
    checked["rainfall_1d_mm"] = pd.to_numeric(checked["rainfall_1d_mm"], errors="coerce")
    if checked["date"].isna().any():
        raise DataQualityError("Invalid dates found. Use YYYY-MM-DD.")
    if checked["district"].isna().any() or (checked["district"] == "").any():
        raise DataQualityError("Blank district names found.")
    if (checked["rainfall_1d_mm"] < 0).any():
        raise DataQualityError("Negative rainfall found; correct it in raw data.")
    if checked.duplicated(["district", "date"]).any():
        raise DataQualityError("Duplicate district-date rows found; aggregate before training.")
    return checked.sort_values(["district", "date"]).reset_index(drop=True)


def _numeric(frame: pd.DataFrame, name: str) -> pd.Series:
    return pd.to_numeric(frame[name], errors="coerce") if name in frame else pd.Series(np.nan, index=frame.index)


def add_features(raw: pd.DataFrame, make_label: bool = True) -> pd.DataFrame:
    """Create features using only the present and earlier observations per district."""
    data = validate_raw_data(raw)
    grouped = data.groupby("district", group_keys=False)
    rain = data["rainfall_1d_mm"]
    for days in (3, 7, 14, 30):
        data[f"rainfall_{days}d_mm"] = grouped["rainfall_1d_mm"].transform(
            lambda values: values.rolling(days, min_periods=days).sum()
        )
    data["rainfall_3d_max_mm"] = grouped["rainfall_1d_mm"].transform(
        lambda values: values.rolling(3, min_periods=3).max()
    )
    data["month"] = data["date"].dt.month
    data["day_of_year"] = data["date"].dt.dayofyear
    data["monsoon_season_flag"] = data["month"].isin([5, 6, 7, 8, 9, 10]).astype(int)

    for column in ("water_level_m", "warning_level_m", "danger_level_m"):
        data[column] = _numeric(data, column)
    data["water_level_change_1d_m"] = grouped["water_level_m"].diff(1)
    data["water_level_change_3d_m"] = grouped["water_level_m"].diff(3)
    data["water_level_above_warning_m"] = data["water_level_m"] - data["warning_level_m"]
    data["water_level_above_danger_m"] = data["water_level_m"] - data["danger_level_m"]
    if "basin" not in data:
        data["basin"] = pd.NA

    if make_label and "flood_event_today" in data:
        event = pd.to_numeric(data["flood_event_today"], errors="coerce")
        if not event.dropna().isin([0, 1]).all():
            raise DataQualityError("flood_event_today must contain only 0, 1, or blank.")
        coverage = pd.to_numeric(data.get("label_coverage_today", pd.Series(1, index=data.index)), errors="coerce")
        future_events = pd.concat([event.groupby(data["district"]).shift(-i) for i in (1, 2, 3)], axis=1)
        future_coverage = pd.concat([coverage.groupby(data["district"]).shift(-i) for i in (1, 2, 3)], axis=1)
        # A zero means the reporting source was unavailable; only explicit coverage=1
        # permits a negative label. This prevents unreported floods becoming false negatives.
        data[TARGET] = future_events.max(axis=1).where(future_coverage.eq(1).all(axis=1))
    return data


def training_frame(prepared: pd.DataFrame) -> pd.DataFrame:
    if TARGET not in prepared:
        raise DataQualityError(f"{TARGET} is absent. Add ASDMA-derived flood_event_today and label coverage first.")
    labelled = prepared.dropna(subset=[TARGET]).copy()
    labelled[TARGET] = labelled[TARGET].astype(int)
    if len(labelled) < 100:
        raise DataQualityError("At least 100 labelled district-days are required before training.")
    if labelled[TARGET].nunique() != 2:
        raise DataQualityError("Training data must contain both flood and no-flood labels.")
    return labelled


def train(prepared: pd.DataFrame, model_path: str | Path) -> dict:
    labelled = training_frame(prepared)
    available = [column for column in MODEL_FEATURES if column in labelled]
    categorical = [column for column in available if column in ("district", "basin")]
    numeric = [column for column in available if column not in categorical]
    cutoff = pd.Timestamp(labelled["date"].quantile(0.80)).normalize()
    train_set, test_set = labelled[labelled.date < cutoff], labelled[labelled.date >= cutoff]
    if train_set.empty or test_set.empty or train_set[TARGET].nunique() != 2:
        raise DataQualityError("Chronological split lacks both classes; collect more labelled history.")
    transformer = ColumnTransformer([
        ("numeric", Pipeline([( "imputer", SimpleImputer(strategy="median", add_indicator=True))]), numeric),
        ("categorical", Pipeline([( "imputer", SimpleImputer(strategy="most_frequent")), ("onehot", OneHotEncoder(handle_unknown="ignore"))]), categorical),
    ])
    model = RandomForestClassifier(n_estimators=400, class_weight="balanced", min_samples_leaf=3, random_state=42, n_jobs=-1)
    pipeline = Pipeline([( "features", transformer), ("model", model)])
    pipeline.fit(train_set[available], train_set[TARGET])
    probabilities = pipeline.predict_proba(test_set[available])[:, 1]
    predictions = (probabilities >= 0.5).astype(int)
    precision, recall, f1, _ = precision_recall_fscore_support(test_set[TARGET], predictions, average="binary", zero_division=0)
    artifact = {"pipeline": pipeline, "features": available, "trained_at": pd.Timestamp.utcnow().isoformat(), "cutoff": str(cutoff.date())}
    Path(model_path).parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(artifact, model_path)
    return {"train_rows": len(train_set), "test_rows": len(test_set), "positive_labels": int(labelled[TARGET].sum()), "pr_auc": round(float(average_precision_score(test_set[TARGET], probabilities)), 4), "precision": round(float(precision), 4), "recall": round(float(recall), 4), "f1": round(float(f1), 4), "cutoff_date": str(cutoff.date())}


def load_model(path: str | Path) -> dict:
    return joblib.load(path)
