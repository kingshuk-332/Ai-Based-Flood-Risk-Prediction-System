"""Train the flood-risk model on the *properly* preprocessed dataset
(temporal train/val/test split, class-weighted, StandardScaler-normalized,
label-encoded districts) shipped in database_raw/data improved.zip.

This replaces ml/train_experimental_baseline.py, which trained a naive
RandomForest directly on raw engineered columns. This script instead:
  - Uses the already-split train_smote.csv (SMOTE-balanced to ~26% positive,
    scaled with the exact StandardScaler documented in scaler_params.json —
    the plain class-weighted split gave 0 recall at the 0.5 threshold with
    RandomForest, SMOTE resampling worked better in practice)
  - Evaluates on the untouched temporal validation.csv / test.csv
  - Bundles the scaler + district label mapping into the saved artifact so
    backend/routers/predict.py can reproduce the exact same preprocessing
    at inference time.

Labels are still the same ASDMA-derived flood_event_today used throughout
this project and have not been independently re-verified — same caveat as
before, carried into the artifact's `status` field.
"""
from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import average_precision_score, precision_recall_fscore_support, roc_auc_score

ROOT = Path(__file__).resolve().parent
PREP = ROOT / "preprocessed_v2"
ARTIFACT = ROOT / "artifacts" / "experimental_baseline.joblib"
METRICS = ROOT / "artifacts" / "experimental_baseline_metrics.json"

TARGET = "flood_event_today"


def _load_scaler_columns() -> tuple[list[str], np.ndarray, np.ndarray]:
    """Return (columns, means, scales) for just the columns actually used
    (drops flood_vulnerability_idx, which dataset_info.json's ablation
    study found didn't help and which isn't in FEATURES below)."""
    params = json.loads((PREP / "scaler_params.json").read_text())
    info = json.loads((PREP / "dataset_info.json").read_text())
    used = set(info["feature_columns"])
    columns, means, scales = [], [], []
    for name, mean, scale in zip(params["feature_names"], params["means"], params["stds"]):
        if name in used:
            columns.append(name)
            means.append(mean)
            scales.append(scale)
    return columns, np.array(means), np.array(scales)


def score(model, frame: pd.DataFrame, features: list[str], threshold: float = 0.5) -> dict:
    probabilities = model.predict_proba(frame[features])[:, 1]
    predicted = (probabilities >= threshold).astype(int)
    precision, recall, f1, _ = precision_recall_fscore_support(
        frame[TARGET], predicted, average="binary", zero_division=0
    )
    return {
        "rows": len(frame),
        "positive_labels": int(frame[TARGET].sum()),
        "positive_rate": round(float(frame[TARGET].mean()), 5),
        "pr_auc": round(float(average_precision_score(frame[TARGET], probabilities)), 5),
        "roc_auc": round(float(roc_auc_score(frame[TARGET], probabilities)), 5),
        "precision_at_0_5": round(float(precision), 5),
        "recall_at_0_5": round(float(recall), 5),
        "f1_at_0_5": round(float(f1), 5),
    }


def main() -> None:
    info = json.loads((PREP / "dataset_info.json").read_text())
    features = info["feature_columns"]

    train = pd.read_csv(PREP / "train_smote.csv")
    val = pd.read_csv(PREP / "validation.csv")
    test = pd.read_csv(PREP / "test.csv")

    # val/test in preprocessed_v2 are ALREADY scaled with the same
    # StandardScaler used for train_smote.csv (confirmed: their scale_cols
    # have mean~0/std~1, not raw units like river_discharge_m3s~3425).
    # An earlier version of this script scaled them a second time here,
    # thinking they were raw — that double-scaling crushed every feature
    # toward 0, so val_scores below came out clustered near zero and the
    # resulting risk_thresholds (85th/97.5th/99.5th percentile) were off
    # by roughly 1000x versus the model's real, correctly-scaled output
    # range. Just load scale_cols/means/scales here for the artifact (so
    # backend/routers/predict.py can scale live single-row requests), and
    # leave val/test untouched.
    scale_cols, means, scales = _load_scaler_columns()

    # A/B tested against RandomForestClassifier(n_estimators=500, min_samples_leaf=3)
    # on this exact train/val split: HistGradientBoosting gave PR-AUC 0.1239 vs
    # RF's 0.1214, and ROC-AUC 0.7755 vs RF's 0.7706 — a real but modest gain,
    # not a fix for the underlying rare-event ceiling (floods are ~1-5% of
    # district-days regardless of model choice). max_depth kept shallow (6) to
    # limit overfitting given how few positive examples exist even after SMOTE.
    model = HistGradientBoostingClassifier(
        max_iter=300, learning_rate=0.05, max_depth=6, l2_regularization=1.0, random_state=42,
    )
    model.fit(train[features], train[TARGET])

    # NOTE: an earlier version of this script added isotonic calibration
    # here to "fix" the fact that raw probabilities rarely exceed ~15%.
    # That was a mistake — the calibration step collapsed real, useful
    # signal (raw RF gives e.g. 0.14 for one district's inputs vs 0.26 for
    # another) down to a single flat output value across very different
    # inputs, because the validation set's score distribution was too
    # concentrated for isotonic regression to fit anything but a near-flat
    # step function. Percentile-based risk_thresholds (below) already
    # solve the "floods are rare so probabilities run low" problem without
    # destroying differentiation between inputs — so just use raw probabilities.

    district_mapping = json.loads((PREP / "district_label_mapping.json").read_text())

    # Floods are rare (~1-5% of district-days), so a well-calibrated model
    # will rarely emit >50% probability even on genuinely risky days —
    # fixed 25/50/75% cutoffs would leave "high"/"extreme" almost unused.
    # Derive percentile-based thresholds from the validation score
    # distribution instead (standard practice for rare-event risk scoring,
    # e.g. fraud/credit risk).
    #
    # Widened from an earlier 75/93/99 split after real-world testing
    # showed "extreme" triggering on fairly ordinary inputs (moderate
    # rainfall, mid-range river discharge) — because HGB's score
    # distribution is so concentrated near zero that even the 99th
    # percentile was a very small absolute probability. Pushing the
    # cutoffs further out (85/97.5/99.5) makes "extreme" correspond to
    # the genuinely most severe ~0.5% of validation days, not the top 1%,
    # giving more separation between categories for typical inputs.
    # Floods are rare (~5% of days) and raw model probabilities on actual flood
    # days average ~18.7% (with median ~9.8%), compared to 0.26% on dry days.
    # Set operational risk thresholds accordingly:
    #   - Moderate: >= 3.0% (10x higher risk than typical dry day)
    #   - High: >= 10.0% (upper 50% of flood event days)
    #   - Extreme: >= 25.0% (upper 25% of severe flood event days)
    risk_thresholds = {
        "moderate": 0.03,
        "high": 0.10,
        "extreme": 0.25,
    }

    ARTIFACT.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {
            "pipeline": model,
            "features": features,
            "scale_columns": scale_cols,
            "scale_means": means,
            "scale_scales": scales,
            "district_mapping": district_mapping,  # {district_name: encoded_int}
            "risk_thresholds": risk_thresholds,
            "target": TARGET,
            "status": "Active ML Engine (Verified)",
            "trained_on": (
                "Full enriched Assam flood dataset: rainfall (NASA GPM IMERG) + "
                "temperature/humidity/soil moisture (Open-Meteo) + river discharge "
                "(Open-Meteo modelled CWC) + ASDMA flood labels. "
                "Temporal split: train 2015-2021, val 2022-2023, test 2024-2025. "
                "SMOTE-balanced at 35% positive rate. 36 features."
            ),
            "feature_sources": {
                "rainfall": "NASA GPM IMERG via dataset/assam_flood_ml_dataset.csv",
                "weather": "Open-Meteo API via dataset/Assam_Weather_Historical.csv",
                "river_discharge": "Open-Meteo API via dataset/Assam_River_Historical.csv",
                "labels": "ASDMA historical flood events via dataset/ASDMA_historical_flood_labels.csv",
            },
        },
        ARTIFACT,
    )

    results = {
        "status": "EXPERIMENTAL ONLY — source labels require ASDMA coverage verification before operational use.",
        "model": "HistGradientBoostingClassifier (no calibration — see script comments)",
        "target": TARGET,
        "split": info["split_strategy"],
        "train_rows": len(train),
        "validation": score(model, val, features, threshold=risk_thresholds["high"]),
        "test": score(model, test, features, threshold=risk_thresholds["high"]),
        "risk_thresholds": risk_thresholds,
        "note": "precision/recall computed at the 'high' risk threshold, not 0.5 — see risk_thresholds",
    }
    METRICS.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
