# 🤖 FloodPred — Machine Learning Engine

The `ml/` package provides a leakage-safe, temporally validated, Platt-calibrated flood risk forecasting pipeline and SHA-256-verified artifact loader covering all 33 districts of Assam (`status: "EXPERIMENTAL"`).

---

## 🏗️ Architecture & Pipeline Overview

```
Raw Hydrometeorological & Geomorphic Sources (dataset/)
├── NASA GPM IMERG Daily Rainfall (2015–2025)
├── Open-Meteo Archive Weather (Temperature, Relative Humidity, Soil Moisture)
├── Open-Meteo Flood API (Modelled River Discharge m³/s)
├── Assam Static DEM & River Network (Mean Elevation, Slope, River Density)
└── ASDMA Historical Flood Event Labels
                          │
                          ▼
Canonical Normalisation & Daily Calendar Feature Engineering
├── ml/district.py::normalize_district (33 districts, slugs & CWC/historical aliases)
├── ml/pipeline.py::_reindex_daily_calendar (contiguous freq="D" per district)
├── 36 Hydrometeorological, Antecedent Lag/Rolling & Geomorphic Features
├── Strict Temporal Split: Train (2015–2021) | Val (2022–2023) | Test (2024–2025)
└── Train-Only StandardScaler + Train-Only SMOTE (0.35 minority ratio)
                          │
                          ▼
Canonical Training & Calibration (ml/train_from_preprocessed.py)
├── HistGradientBoostingClassifier (max_iter=300, max_depth=6, monotonic_cst)
├── Sigmoid Platt Calibration on Val via CalibratedClassifierCV(FrozenEstimator(...))
├── Validation F1-Optimal Operating Threshold (0.07866) & Rare-Event Risk Tiers:
│     Safe (<3%) | Moderate (≥3%) | High (≥10%) | Extreme (≥25%)
└── Canonical Schema v1.0 + SHA-256 Sidecar (ml/artifact.py)
      ├── ml/artifacts/experimental_baseline.joblib
      ├── ml/artifacts/experimental_baseline.joblib.sha256
      └── ml/artifacts/experimental_baseline_metrics.json
```

---

## 🔑 Core Modules & Integrity Guarantees

- **`ml/district.py` (`normalize_district`, `normalize_district_series`, `UnknownDistrictError`)**:
  - Resolves all 33 `DISTRICTS_SEED` slugs (`"kamrup-metro"`, `"dima-hasao"`, `"south-salmara"`), display names, and legacy CWC/ASDMA spellings (`"MARIGAON"`, `"SIVSAGAR"`, `"NORTH CACHAR HILLS"`, `"KARBI ANGLONG"`) to the exact keys in `ml/preprocessed_v2/district_label_mapping.json`.
  - Rejects unknown or blank district inputs immediately (`UnknownDistrictError` -> `HTTP 422` in `backend/routers/predict.py` and `ml/api.py`), never silently encoding unknown districts as `-1`.
- **`ml/pipeline.py` (Contiguous `freq="D"` Calendar Reindexing & Leakage Guards)**:
  - Reindexes each district's time series onto a complete daily calendar (`pd.date_range(..., freq="D")`) **before** computing 1d/3d/7d/14d/30d rolling totals, 1d/3d water-level changes, or forward 72-hour flood windows (`flood_next_72h`), preventing missing observation dates from collapsing multi-day gaps into 1-day deltas.
  - Note: `ml/pipeline.py` / `ml/cli.py` build ad-hoc raw-CSV RandomForest artifacts (`flood_model.joblib`) and are guarded from ever overwriting `experimental_baseline.joblib`.
- **`ml/train_from_preprocessed.py` (Sole Canonical Trainer & `FrozenEstimator` Platt Calibration)**:
  - Fits a monotonic-constrained `HistGradientBoostingClassifier` (`scikit-learn==1.9.1`) on `train_smote.csv` (`54,905` rows, 2015–2021).
  - Corrects SMOTE probability inflation on held-out `validation.csv` (2022–2023) using `CalibratedClassifierCV(FrozenEstimator(base_model), method="sigmoid")` — zero deprecation warnings and strictly monotonic so ranking (`ROC-AUC` / `PR-AUC`) is preserved without step plateaus.
  - Selects `operating_threshold = 0.07866` on `validation.csv` (maximising F1) and evaluates `test.csv` (2024–2025) once at that exact threshold.
- **`ml/artifact.py` (`load_artifact`, `save_canonical_artifact`, `ArtifactValidationError`)**:
  - Verifies `experimental_baseline.joblib.sha256` using constant-time `hmac.compare_digest` **before** calling `joblib.load` (preventing untrusted or corrupted pickle deserialisation).
  - Validates `schema_version == "1.0"`, all 16 required dictionary keys, `predict_proba` capability, scaler array dimensions, and `sklearn_version`, caching validated bundles via `@lru_cache(maxsize=8)` keyed by `(resolved_path, combined_mtime_ns)` so file or sidecar edits automatically invalidate cache entries.

---

## 📈 Empirical Evaluation Metrics & `EXPERIMENTAL` Status

Values below come directly from [`ml/artifacts/experimental_baseline_metrics.json`](./artifacts/experimental_baseline_metrics.json) (`trained_at: 2026-12-02T18:03:43Z`, `scikit-learn 1.9.1`):

| Split | Years | Rows | Positive Floods | Base Rate | ROC-AUC | PR-AUC | Brier Score | Precision (`@0.07866`) | Recall (`@0.07866`) | F1 (`@0.07866`) | Recall `@ P >= 0.20` |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Validation** | 2022–2023 | 12,144 | 671 | 5.53% | `0.82733` | `0.17545` | `0.04863` | `0.15983` | `0.67362` | `0.25836` | `0.13413` |
| **Test (Held-Out)** | 2024–2025 | 12,144 | 117 | 0.96% | `0.95294` | `0.13634` | `0.01249` | `0.04417` | `1.00000` | `0.08460` | `0.26496` |

> **Why Model Status Is `EXPERIMENTAL`**: Although discrimination (`ROC-AUC = 0.953` on 2024–2025 test) and probability calibration (`Brier = 0.0125`) are strong, ASDMA historical label coverage requires independent reconciliation and rare-event precision at the `0.07866` operating threshold remains modest (`16.0%` on validation, `4.4%` on low-prevalence 2024–2025 test). Predictions are therefore blended (`0.45` ML + `0.55` physical stress) in `backend/routers/predict.py` and labelled **`EXPERIMENTAL`** for decision-support rather than autonomous evacuation orders.

---

## 📊 Feature Set Specification (36 Features)

| Feature Domain | Features Included |
|---|---|
| **Precipitation** | `rainfall_mm`, `rainfall_lag_1d`, `rainfall_lag_2d`, `rainfall_lag_3d`, `rainfall_lag_7d`, `rainfall_rolling_3d`, `rainfall_rolling_7d`, `rainfall_max_7d`, `dry_days_7d`, `consecutive_rainy_days`, `rainfall_percentile`, `rainfall_change_1d`, `is_heavy_rain`, `sustained_heavy_rain` |
| **Atmospheric & Soil** | `temperature_c`, `humidity_pct`, `soil_moisture_pct`, plus 1d lag and 3d/7d rolling statistics for temperature, humidity, and soil moisture |
| **Hydrology** | `river_discharge_m3s`, `river_discharge_m3s_lag_1d`, `river_discharge_m3s_rolling_3d`, `river_discharge_m3s_rolling_7d` |
| **Topography & Seasonality** | `Mean_Elevation_m`, `Mean_Slope_deg`, `River_Density`, `monsoon_phase`, `district_encoded`, `month` |

---

## 🚀 Quick Start: Training, Standalone API & Testing

Run from the **repository root** (Python `3.12` in `.python-version`):

```bash
# 1. Install locked ML & test dependencies
pip install -r ml/requirements.lock -r requirements-dev.lock
pip check

# 2. Retrain canonical model, write .sha256 sidecar & refresh metrics JSON
python -m ml.train_from_preprocessed

# 3. (Optional) Run standalone ML inference microservice
uvicorn ml.api:app --reload --port 8001

# 4. Run ML calendar-reindexing, leakage, district & calibration unit tests
.venv\Scripts\python.exe -m pytest ml/tests -q -p no:randomly -W error::sklearn.exceptions.InconsistentVersionWarning
```
