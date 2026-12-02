"""Reproducible, leakage-safe preparation and training utilities.

WARNING: ``train()`` here builds an ad-hoc RandomForest pipeline from raw CSVs
(e.g. via ``ml/cli.py`` -> ``ml/artifacts/flood_model.joblib``) and MUST NEVER
overwrite ``ml/artifacts/experimental_baseline.joblib``. Only
``ml/train_from_preprocessed.py`` writes the canonical served artifact.
"""
from __future__ import annotations

from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import average_precision_score, precision_recall_fscore_support
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

from ml.district import UnknownDistrictError, normalize_district_series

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
    """Normalise district names via ml.district (see ml/district.py for East vs West
    Karbi Anglong disambiguation and legacy CWC alias justification)."""
    if series.isna().any():
        raise DataQualityError("Blank district names found.")
    as_str = series.astype(str).str.strip()
    if (as_str == "").any():
        raise DataQualityError("Blank district names found.")
    try:
        return normalize_district_series(as_str)
    except UnknownDistrictError as exc:
        raise DataQualityError(str(exc)) from exc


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


def _reindex_daily_calendar(data: pd.DataFrame) -> tuple[pd.DataFrame, pd.Series]:
    """Reindex each district to a complete daily calendar (freq='D') so missing
    dates never collapse multi-day gaps into 1-day diffs or shifted 72h labels."""
    frames: list[pd.DataFrame] = []
    for district, group in data.groupby("district", sort=True):
        ordered = group.sort_values("date").copy()
        ordered["_observed"] = True
        if "label_coverage_today" not in ordered:
            ordered["label_coverage_today"] = 1
        full_dates = pd.date_range(ordered["date"].min(), ordered["date"].max(), freq="D")
        reindexed = ordered.set_index("date").reindex(full_dates)
        reindexed.index.name = "date"
        reindexed = reindexed.reset_index()
        reindexed["district"] = district
        reindexed["_observed"] = reindexed["_observed"].eq(True)
        reindexed.loc[~reindexed["_observed"], "label_coverage_today"] = 0
        frames.append(reindexed)
    if not frames:
        return data.copy(), pd.Series(dtype=bool)
    combined = pd.concat(frames, ignore_index=True)
    observed = combined.pop("_observed")
    return combined, observed


def add_features(raw: pd.DataFrame, make_label: bool = True) -> pd.DataFrame:
    """Create features using only the present and earlier observations per district."""
    validated = validate_raw_data(raw)
    data, observed = _reindex_daily_calendar(validated)
    data["rainfall_1d_mm"] = pd.to_numeric(data["rainfall_1d_mm"], errors="coerce")
    grouped = data.groupby("district", group_keys=False)
    for days in (3, 7, 14, 30):
        data[f"rainfall_{days}d_mm"] = grouped["rainfall_1d_mm"].transform(
            lambda values: values.rolling(days, min_periods=days).sum()
        )
    data["rainfall_3d_max_mm"] = grouped["rainfall_1d_mm"].transform(
        lambda values: values.rolling(3, min_periods=3).max()
    )
    data["rainfall_7d_max_mm"] = grouped["rainfall_1d_mm"].transform(
        lambda values: values.rolling(7, min_periods=7).max()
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
        data["basin"] = np.nan
    else:
        data["basin"] = data["basin"].astype(object).where(data["basin"].notna(), np.nan)

    if make_label and "flood_event_today" in validated:
        event = pd.to_numeric(data["flood_event_today"], errors="coerce")
        if not event.dropna().isin([0, 1]).all():
            raise DataQualityError("flood_event_today must contain only 0, 1, or blank.")
        coverage = pd.to_numeric(data["label_coverage_today"], errors="coerce")
        future_events = pd.concat([event.groupby(data["district"]).shift(-i) for i in (1, 2, 3)], axis=1)
        future_coverage = pd.concat([coverage.groupby(data["district"]).shift(-i) for i in (1, 2, 3)], axis=1)
        # A zero means the reporting source was unavailable; only explicit coverage=1
        # permits a negative label. Unobserved synthetic gap rows never receive a label.
        labels = future_events.max(axis=1).where(future_coverage.eq(1).all(axis=1))
        data[TARGET] = labels.where(observed)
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


def train(prepared: pd.DataFrame, model_path: str | Path = "ml/artifacts/flood_model.joblib") -> dict:
    if Path(model_path).name == "experimental_baseline.joblib":
        raise ValueError(
            "ml.pipeline.train must not overwrite canonical experimental_baseline.joblib; "
            "run ml/train_from_preprocessed.py instead."
        )
    labelled = training_frame(prepared)
    available = [column for column in MODEL_FEATURES if column in labelled]
    categorical = [column for column in available if column in ("district", "basin")]
    numeric = [column for column in available if column not in categorical]
    cutoff = pd.Timestamp(labelled["date"].quantile(0.80)).normalize()
    train_set, test_set = labelled[labelled.date < cutoff], labelled[labelled.date >= cutoff]
    if train_set.empty or test_set.empty or train_set[TARGET].nunique() != 2:
        raise DataQualityError("Chronological split lacks both classes; collect more labelled history.")
    transformer = ColumnTransformer([
        ("numeric", Pipeline([("imputer", SimpleImputer(strategy="median", add_indicator=True, keep_empty_features=True))]), numeric),
        ("categorical", Pipeline([("imputer", SimpleImputer(strategy="constant", fill_value="unknown", keep_empty_features=True)), ("onehot", OneHotEncoder(handle_unknown="ignore"))]), categorical),
    ])
    model = RandomForestClassifier(n_estimators=400, class_weight="balanced", min_samples_leaf=3, random_state=42, n_jobs=-1)
    pipeline = Pipeline([( "features", transformer), ("model", model)])
    pipeline.fit(train_set[available], train_set[TARGET])
    probabilities = pipeline.predict_proba(test_set[available])[:, 1]
    predictions = (probabilities >= 0.5).astype(int)
    precision, recall, f1, _ = precision_recall_fscore_support(test_set[TARGET], predictions, average="binary", zero_division=0)
    artifact = {"pipeline": pipeline, "features": available, "trained_at": pd.Timestamp.now("UTC").isoformat(), "cutoff": str(cutoff.date())}
    Path(model_path).parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(artifact, model_path)
    return {"train_rows": len(train_set), "test_rows": len(test_set), "positive_labels": int(labelled[TARGET].sum()), "pr_auc": round(float(average_precision_score(test_set[TARGET], probabilities)), 4), "precision": round(float(precision), 4), "recall": round(float(recall), 4), "f1": round(float(f1), 4), "cutoff_date": str(cutoff.date())}


def load_model(path: str | Path) -> dict:
    return joblib.load(path)
