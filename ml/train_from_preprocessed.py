"""Train the flood-risk model on the preprocessed dataset
(temporal train/val/test split, StandardScaler-normalized, label-encoded
districts) with validation-split probability calibration and threshold selection.

Methodology:
  - Fits HistGradientBoostingClassifier on train_smote.csv (2015-2021).
  - Applies Platt (sigmoid) probability calibration on validation.csv (2022-2023)
    via ``CalibratedClassifierCV(FrozenEstimator(base_model), method="sigmoid")``,
    correcting SMOTE probability inflation while preserving monotonic ranking.
  - Selects the binary operating threshold on validation.csv (maximising F1) and
    evaluates untouched test.csv (2024-2025) at that exact threshold.
  - Keeps status ``"EXPERIMENTAL"`` because ASDMA source label coverage has not
    been independently reconciled and rare-event precision remains modest.
"""
from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.frozen import FrozenEstimator
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    precision_recall_curve,
    precision_recall_fscore_support,
    roc_auc_score,
)

from ml.artifact import CANONICAL_SCHEMA_VERSION, save_canonical_artifact

ROOT = Path(__file__).resolve().parent
PREP = ROOT / "preprocessed_v2"
ARTIFACT = ROOT / "artifacts" / "experimental_baseline.joblib"
METRICS = ROOT / "artifacts" / "experimental_baseline_metrics.json"

TARGET = "flood_event_today"
FIXED_PRECISION_TARGET = 0.20

MONOTONIC_INCREASING_FEATURES = frozenset(
    {
        "rainfall_mm",
        "rainfall_lag_1d",
        "rainfall_lag_2d",
        "rainfall_lag_3d",
        "rainfall_lag_7d",
        "rainfall_rolling_3d",
        "rainfall_rolling_7d",
        "rainfall_max_7d",
        "consecutive_rainy_days",
        "rainfall_percentile",
        "rainfall_change_1d",
        "is_heavy_rain",
        "sustained_heavy_rain",
        "river_discharge_m3s",
        "river_discharge_m3s_lag_1d",
        "river_discharge_m3s_rolling_3d",
        "river_discharge_m3s_rolling_7d",
    }
)
MONOTONIC_DECREASING_FEATURES = frozenset({"dry_days_7d"})


def _load_scaler_columns() -> tuple[list[str], np.ndarray, np.ndarray]:
    """Return (columns, means, scales) for the feature columns used by the model."""
    params = json.loads((PREP / "scaler_params.json").read_text(encoding="utf-8"))
    info = json.loads((PREP / "dataset_info.json").read_text(encoding="utf-8"))
    used = set(info["feature_columns"])
    columns, means, scales = [], [], []
    for name, mean, scale in zip(params["feature_names"], params["means"], params["stds"]):
        if name in used:
            columns.append(name)
            means.append(mean)
            scales.append(scale)
    return columns, np.array(means), np.array(scales)


def select_operating_threshold(y_true: pd.Series | np.ndarray, probabilities: np.ndarray) -> float:
    """Select the operating threshold on the validation split that maximises F1."""
    precisions, recalls, thresholds = precision_recall_curve(y_true, probabilities)
    if len(thresholds) == 0:
        return 0.10
    denom = precisions[:-1] + recalls[:-1]
    f1_scores = np.divide(
        2.0 * precisions[:-1] * recalls[:-1],
        denom,
        out=np.zeros_like(denom, dtype=float),
        where=denom > 0,
    )
    best_idx = int(np.argmax(f1_scores))
    return round(float(thresholds[best_idx]), 5)


def recall_at_fixed_precision(
    y_true: pd.Series | np.ndarray,
    probabilities: np.ndarray,
    min_precision: float = FIXED_PRECISION_TARGET,
) -> float:
    """Return maximum recall achievable while maintaining precision >= min_precision."""
    precisions, recalls, _ = precision_recall_curve(y_true, probabilities)
    eligible = recalls[precisions >= min_precision]
    if len(eligible) == 0:
        return 0.0
    return round(float(np.max(eligible)), 5)


def score(
    model,
    frame: pd.DataFrame,
    features: list[str],
    operating_threshold: float,
    fixed_precision: float = FIXED_PRECISION_TARGET,
) -> dict:
    y_true = frame[TARGET].to_numpy()
    probabilities = model.predict_proba(frame[features])[:, 1]

    pred_op = (probabilities >= operating_threshold).astype(int)
    precision_op, recall_op, f1_op, _ = precision_recall_fscore_support(
        y_true, pred_op, average="binary", zero_division=0
    )

    pred_05 = (probabilities >= 0.5).astype(int)
    precision_05, recall_05, f1_05, _ = precision_recall_fscore_support(
        y_true, pred_05, average="binary", zero_division=0
    )

    return {
        "rows": int(len(frame)),
        "positive_labels": int(y_true.sum()),
        "positive_rate": round(float(y_true.mean()), 5),
        "pr_auc": round(float(average_precision_score(y_true, probabilities)), 5),
        "roc_auc": round(float(roc_auc_score(y_true, probabilities)), 5),
        "brier_score": round(float(brier_score_loss(y_true, probabilities)), 5),
        "fixed_precision_target": fixed_precision,
        "recall_at_fixed_precision": recall_at_fixed_precision(y_true, probabilities, fixed_precision),
        "operating_threshold": round(float(operating_threshold), 5),
        "precision": round(float(precision_op), 5),
        "recall": round(float(recall_op), 5),
        "f1": round(float(f1_op), 5),
        "precision_at_0_5": round(float(precision_05), 5),
        "recall_at_0_5": round(float(recall_05), 5),
        "f1_at_0_5": round(float(f1_05), 5),
    }


def main() -> None:
    info = json.loads((PREP / "dataset_info.json").read_text(encoding="utf-8"))
    features = info["feature_columns"]

    train = pd.read_csv(PREP / "train_smote.csv")
    val = pd.read_csv(PREP / "validation.csv")
    test = pd.read_csv(PREP / "test.csv")

    scale_cols, means, scales = _load_scaler_columns()

    monotonic_cst = [
        1 if feat in MONOTONIC_INCREASING_FEATURES else (-1 if feat in MONOTONIC_DECREASING_FEATURES else 0)
        for feat in features
    ]
    base_model = HistGradientBoostingClassifier(
        max_iter=300,
        learning_rate=0.05,
        max_depth=6,
        l2_regularization=1.0,
        monotonic_cst=monotonic_cst,
        random_state=42,
    )
    base_model.fit(train[features], train[TARGET])

    # Calibrate SMOTE-trained tree scores on the held-out temporal validation split
    # using Platt (sigmoid) scaling via FrozenEstimator (zero deprecation warnings,
    # strictly monotonic so ranking/PR-AUC is preserved without flat step plateaus).
    calibrated_model = CalibratedClassifierCV(
        FrozenEstimator(base_model),
        method="sigmoid",
    )
    calibrated_model.fit(val[features], val[TARGET])

    val_probs = calibrated_model.predict_proba(val[features])[:, 1]
    operating_threshold = select_operating_threshold(val[TARGET], val_probs)

    val_metrics = score(calibrated_model, val, features, operating_threshold=operating_threshold)
    test_metrics = score(calibrated_model, test, features, operating_threshold=operating_threshold)

    district_mapping = json.loads((PREP / "district_label_mapping.json").read_text(encoding="utf-8"))
    risk_thresholds = {
        "moderate": 0.03,
        "high": 0.10,
        "extreme": 0.25,
    }

    model_name = "HistGradientBoostingClassifier + SigmoidCalibration (scikit-learn)"
    trained_at = pd.Timestamp.now("UTC").isoformat()
    results = {
        "status": (
            "EXPERIMENTAL — source labels require ASDMA coverage verification and "
            "rare-event precision remains modest; not an operational warning."
        ),
        "model": model_name,
        "schema_version": CANONICAL_SCHEMA_VERSION,
        "sklearn_version": sklearn.__version__,
        "target": TARGET,
        "split": info["split_strategy"],
        "train_rows": int(len(train)),
        "operating_threshold": operating_threshold,
        "validation": val_metrics,
        "test": test_metrics,
        "risk_thresholds": risk_thresholds,
        "trained_at": trained_at,
        "note": (
            f"Probabilities calibrated via sigmoid Platt scaling on validation split; "
            f"precision/recall/f1 evaluated at validation-selected operating_threshold={operating_threshold}."
        ),
    }

    artifact_payload = {
        "schema_version": CANONICAL_SCHEMA_VERSION,
        "sklearn_version": sklearn.__version__,
        "model_name": model_name,
        "trained_at": trained_at,
        "metrics": results,
        "pipeline": calibrated_model,
        "features": features,
        "scale_columns": scale_cols,
        "scale_means": means,
        "scale_scales": scales,
        "district_mapping": district_mapping,
        "risk_thresholds": risk_thresholds,
        "operating_threshold": operating_threshold,
        "target": TARGET,
        "status": "EXPERIMENTAL",
        "trained_on": (
            "Full enriched Assam flood dataset: rainfall (NASA GPM IMERG) + "
            "temperature/humidity/soil moisture (Open-Meteo) + river discharge "
            "(Open-Meteo modelled CWC) + ASDMA flood labels. "
            "Temporal split: train 2015-2021 (SMOTE 0.35), val 2022-2023 (sigmoid calibration), "
            "test 2024-2025. 36 features."
        ),
        "feature_sources": {
            "rainfall": "NASA GPM IMERG via dataset/assam_flood_ml_dataset.csv",
            "weather": "Open-Meteo API via dataset/Assam_Weather_Historical.csv",
            "river_discharge": "Open-Meteo API via dataset/Assam_River_Historical.csv",
            "labels": "ASDMA historical flood events via dataset/ASDMA_historical_flood_labels.csv",
        },
    }
    save_canonical_artifact(artifact_payload, ARTIFACT)

    METRICS.parent.mkdir(parents=True, exist_ok=True)
    METRICS.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
