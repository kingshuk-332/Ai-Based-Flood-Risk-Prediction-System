# 🤖 FloodGuard Assam — Machine Learning Engine

The ML subsystem provides a leakage-free, temporally-validated flood forecasting engine for Assam's 33 districts, trained on high-resolution precipitation, hydrological discharge, atmospheric conditions, and digital elevation data.

---

## 🏗️ Architecture & Pipeline Overview

```
Raw Sources (dataset/)
├── NASA GPM IMERG Daily Rainfall (2015–2025)
├── Open-Meteo Historical Weather (Temp, Humidity, Soil Moisture)
├── Open-Meteo Flood API (River Discharge m³/s)
├── Assam Static DEM (Elevation, Slope, River Density)
└── ASDMA Historical Flood Event Labels
                          │
                          ▼
Feature Engineering & Temporal Split (ml/preprocessed_v2/)
├── 36 Hydrometeorological Signals
├── Temporal Partition: Train (2015-2021) | Val (2022-2023) | Test (2024-2025)
├── StandardScaler Normalization (Fit on Train only)
└── SMOTE Class Balancing (35% Positives on Train only)
                          │
                          ▼
Model Training (ml/train_from_preprocessed.py)
├── HistGradientBoostingClassifier (max_iter=300, max_depth=6)
├── Rare-Event Thresholding: Safe (<3%) | Mod (≥3%) | High (≥10%) | Ext (≥25%)
└── Saved Artifact (ml/artifacts/experimental_baseline.joblib)
```

---

## 📊 Feature Set Specification (36 Features)

| Feature Domain | Features Included |
|---|---|
| **Precipitation** | `rainfall_mm`, `rainfall_lag_1d`, `rainfall_lag_2d`, `rainfall_lag_3d`, `rainfall_lag_7d`, `rainfall_rolling_3d`, `rainfall_rolling_7d`, `rainfall_max_7d`, `dry_days_7d`, `consecutive_rainy_days`, `rainfall_percentile`, `rainfall_change_1d`, `is_heavy_rain`, `sustained_heavy_rain` |
| **Atmospheric & Soil** | `temperature_c`, `humidity_pct`, `soil_moisture_pct`, rolling 3d/7d & 1d lag terms for humidity and soil moisture |
| **Hydrology** | `river_discharge_m3s`, `river_discharge_m3s_lag_1d`, `river_discharge_m3s_rolling_3d`, `river_discharge_m3s_rolling_7d` |
| **Topography & Geomorphology** | `Mean_Elevation_m`, `Mean_Slope_deg`, `River_Density`, `monsoon_phase`, `district_encoded`, `month` |

---

## 🚀 Quick Start: Training & Inference

### 1. Install ML Dependencies

```bash
pip install -r ml/requirements.txt
```

### 2. Train the Model

Train `HistGradientBoostingClassifier` on the preprocessed v2 dataset:

```bash
python -m ml.train_from_preprocessed
```

This will:
1. Load `ml/preprocessed_v2/train_smote.csv`, `validation.csv`, and `test.csv`.
2. Fit `HistGradientBoostingClassifier`.
3. Compute evaluation metrics (PR-AUC, ROC-AUC, Precision, Recall).
4. Save the bundle to `ml/artifacts/experimental_baseline.joblib` and metrics to `ml/artifacts/experimental_baseline_metrics.json`.

### 3. Run Standalone ML Prediction API

```bash
uvicorn ml.api:app --reload --port 8000
```

---

## 🛠️ Dataset Engineering Utilities

- **`backfill_open_meteo.py`**: Fetches 10-year daily weather (temperature, relative humidity, soil moisture) and river discharge ($m^3/s$) for all 33 Assam districts from Open-Meteo public archive APIs.
- **`ml/rebuild_preprocessed_with_extra_features.py`**: Merges raw NASA rainfall, DEM features, Open-Meteo weather/river histories, and ASDMA labels, computes rolling lags, applies temporal splitting, fits standard scalers, and generates SMOTE balanced splits in `ml/preprocessed_v2/`.
- **`check_label_consistency.py`**: Statistical triage utility that flags physically implausible flood event labels for manual domain inspection.

---

## 🧪 Testing

Execute the ML pipeline unit tests:

```bash
.venv\Scripts\pytest ml/tests
```
