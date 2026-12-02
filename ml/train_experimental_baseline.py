"""Train an explicitly experimental 72-hour RandomForest baseline from the raw dataset.

WARNING: Do NOT point this script at ``ml/artifacts/experimental_baseline.joblib``.
``ml/train_from_preprocessed.py`` is the SOLE canonical trainer allowed to write
``ml/artifacts/experimental_baseline.joblib`` (with its ``.sha256`` sidecar and
canonical schema). This exploratory script writes to a separate ``legacy_72h_rf_experiment``
path so it can never overwrite the production-served artifact.
"""
from __future__ import annotations

import json
from pathlib import Path

import joblib
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import average_precision_score, precision_recall_fscore_support, roc_auc_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

from ml.artifact import CANONICAL_ARTIFACT_NAME

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "dataset" / "assam_flood_ml_dataset.csv"
ARTIFACT = ROOT / "ml" / "artifacts" / "legacy_72h_rf_experiment.joblib"
METRICS = ROOT / "ml" / "artifacts" / "legacy_72h_rf_experiment_metrics.json"

FEATURES = [
    "district", "month", "rainfall_mm", "rainfall_lag_1d", "rainfall_lag_2d",
    "rainfall_lag_3d", "rainfall_lag_7d", "rainfall_rolling_3d", "rainfall_rolling_5d",
    "rainfall_rolling_7d", "rainfall_max_7d", "dry_days_7d", "consecutive_rainy_days",
    "rainfall_percentile", "Area_km2", "Mean_Elevation_m", "Mean_Slope_deg",
    "River_Density", "River_Length_km",
]


def load_data() -> pd.DataFrame:
    data = pd.read_csv(SOURCE)
    data["date"] = pd.to_datetime(data["date"], errors="raise")
    data = data.sort_values(["district", "date"]).reset_index(drop=True)
    future = pd.concat(
        [data.groupby("district")["flood_event_today"].shift(-offset) for offset in (1, 2, 3)], axis=1
    )
    data["flood_next_72h"] = future.max(axis=1)
    # The last three days in each district have no complete 72-hour outcome.
    return data.dropna(subset=["flood_next_72h"]).copy()


def score(model: Pipeline, frame: pd.DataFrame) -> dict:
    probabilities = model.predict_proba(frame[FEATURES])[:, 1]
    predicted = (probabilities >= 0.5).astype(int)
    precision, recall, f1, _ = precision_recall_fscore_support(
        frame["flood_next_72h"], predicted, average="binary", zero_division=0
    )
    return {
        "rows": len(frame),
        "positive_labels": int(frame["flood_next_72h"].sum()),
        "positive_rate": round(float(frame["flood_next_72h"].mean()), 5),
        "pr_auc": round(float(average_precision_score(frame["flood_next_72h"], probabilities)), 5),
        "roc_auc": round(float(roc_auc_score(frame["flood_next_72h"], probabilities)), 5),
        "precision_at_0_5": round(float(precision), 5),
        "recall_at_0_5": round(float(recall), 5),
        "f1_at_0_5": round(float(f1), 5),
    }


def main() -> None:
    data = load_data()
    train = data[data.date <= "2021-12-31"]
    validation = data[(data.date >= "2022-01-01") & (data.date <= "2023-12-31")]
    test = data[data.date >= "2024-01-01"]
    if any(part.empty or part.flood_next_72h.nunique() < 2 for part in (train, validation, test)):
        raise ValueError("Temporal split must contain both classes in train, validation, and test data.")

    numeric = [feature for feature in FEATURES if feature != "district"]
    preprocess = ColumnTransformer([
        ("numeric", Pipeline([( "imputer", SimpleImputer(strategy="median"))]), numeric),
        ("district", OneHotEncoder(handle_unknown="ignore"), ["district"]),
    ])
    classifier = RandomForestClassifier(
        n_estimators=500, class_weight="balanced", min_samples_leaf=3,
        random_state=42, n_jobs=-1,
    )
    model = Pipeline([( "preprocess", preprocess), ("classifier", classifier)])
    model.fit(train[FEATURES], train["flood_next_72h"])

    if ARTIFACT.name == CANONICAL_ARTIFACT_NAME:
        raise ValueError(
            f"{__file__} must not overwrite {CANONICAL_ARTIFACT_NAME}; run ml/train_from_preprocessed.py."
        )
    ARTIFACT.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump({"pipeline": model, "features": FEATURES, "target": "flood_next_72h", "status": "experimental_unverified_labels"}, ARTIFACT)
    results = {
        "status": "EXPERIMENTAL ONLY — source labels require ASDMA coverage verification before operational use.",
        "model": "RandomForestClassifier",
        "target": "flood_next_72h",
        "split": "train: 2015-2021, validation: 2022-2023, test: 2024-2025",
        "validation": score(model, validation),
        "test": score(model, test),
    }
    METRICS.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
