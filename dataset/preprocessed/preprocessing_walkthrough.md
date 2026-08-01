# Walkthrough: Assam Flood ML Pipeline Improvements

## Summary of Changes

Four targeted improvements were applied across [build_ml_dataset.py](file:///c:/Users/choud/Desktop/data/build_ml_dataset.py) and [preprocess_ml_dataset.py](file:///c:/Users/choud/Desktop/data/preprocess_ml_dataset.py), then verified end-to-end.

---

## 1. Focus on Rainfall-Derived Features

**4 new features** added in [build_ml_dataset.py](file:///c:/Users/choud/Desktop/data/build_ml_dataset.py):

| Feature | Type | Correlation with Target | Rank |
|---|---|---|---|
| `consecutive_rainy_days` | int | **+0.1462** | **3rd** |
| `rainfall_max_7d` | float | **+0.1403** | **4th** |
| `dry_days_7d` | int | **-0.1224** | 5th (negative) |
| `rainfall_percentile` | float | +0.0808 | 10th |

> [!TIP]
> `consecutive_rainy_days` immediately became the **3rd most correlated feature** with flood events, confirming that sustained multi-day rain is a strong flood trigger even when daily totals are moderate.

**Removed**: `day_of_year` (r=0.99 with `month`, redundant in a monsoon-only dataset).

---

## 2. Static Geographic Features Removed

Dropped in [preprocess_ml_dataset.py](file:///c:/Users/choud/Desktop/data/preprocess_ml_dataset.py) Step 3:

| Feature | Reason |
|---|---|
| `Area_km2` | r=0.96 with `River_Length_km`; no direct causal mechanism for daily flood triggering |
| `River_Length_km` | Redundant with `River_Density` (which is `River_Length_km / Area_km2`) |

**Kept**: `Mean_Elevation_m`, `Mean_Slope_deg`, `River_Density` -- all have clear physical justification.

---

## 3. Ablation Study: `flood_vulnerability_idx`

Replaced partial correlation with a proper ablation study in [preprocess_ml_dataset.py](file:///c:/Users/choud/Desktop/data/preprocess_ml_dataset.py) Step 8. Trained a class-weighted Random Forest with and without the feature:

| Metric | WITH | WITHOUT | Delta |
|---|---|---|---|
| Recall | 0.1744 | 0.1908 | **-1.64pp** |
| Precision | 0.0774 | 0.0848 | **-0.73pp** |
| F1 | 0.1072 | 0.1174 | **-1.01pp** |
| ROC-AUC | 0.7014 | 0.7005 | +0.09pp |
| PR-AUC | 0.0911 | 0.0924 | -0.13pp |

**Average improvement: -0.68pp** -- the feature actually **hurts** performance.

> [!IMPORTANT]
> **Decision: DROPPED.** The feature is a ratio of `River_Density / (Elevation + 1)`, but `River_Density` has a narrow range (0.41-0.78) across all 33 districts, making the index essentially just `1/elevation`. The tree-based model can already learn this from `Mean_Elevation_m` directly.

---

## 4. Class-Weighted Training vs SMOTE

Added a parallel class-weighted training path in [preprocess_ml_dataset.py](file:///c:/Users/choud/Desktop/data/preprocess_ml_dataset.py) Step 9:

| Path | File | Strategy | Rows |
|---|---|---|---|
| **A: SMOTE** | [train_smote.csv](file:///c:/Users/choud/Desktop/data/preprocessed/train_smote.csv) | Synthetic oversampling (0.35 ratio) | 54,950 |
| **B: Class Weights** | [train_weighted.csv](file:///c:/Users/choud/Desktop/data/preprocessed/train_weighted.csv) | Sample weight column + loss reweighting | 42,273 |

Class weight parameters saved to [dataset_info.json](file:///c:/Users/choud/Desktop/data/preprocessed/dataset_info.json):
- `sklearn balanced`: Class 0 = 0.5193, Class 1 = **13.4713**
- `scale_pos_weight` (XGBoost): **25.94**

---

## Before vs After Feature Comparison

| # | Before (20 features) | After (20 features) |
|---|---|---|
| 1 | `month` | `month` |
| 2 | ~~`day_of_year`~~ | `rainfall_mm` |
| 3 | `rainfall_mm` | `rainfall_lag_1d` |
| 4 | `rainfall_lag_1d` | `rainfall_lag_2d` |
| 5 | `rainfall_lag_2d` | `rainfall_lag_3d` |
| 6 | `rainfall_lag_3d` | `rainfall_lag_7d` |
| 7 | `rainfall_lag_7d` | `rainfall_rolling_3d` |
| 8 | `rainfall_rolling_3d` | `rainfall_rolling_7d` |
| 9 | `rainfall_rolling_7d` | **`rainfall_max_7d`** (NEW) |
| 10 | ~~`Area_km2`~~ | **`dry_days_7d`** (NEW) |
| 11 | `Mean_Elevation_m` | **`consecutive_rainy_days`** (NEW) |
| 12 | `Mean_Slope_deg` | **`rainfall_percentile`** (NEW) |
| 13 | `River_Density` | `Mean_Elevation_m` |
| 14 | ~~`River_Length_km`~~ | `Mean_Slope_deg` |
| 15 | `rainfall_change_1d` | `River_Density` |
| 16 | `is_heavy_rain` | `rainfall_change_1d` |
| 17 | `sustained_heavy_rain` | `is_heavy_rain` |
| 18 | ~~`flood_vulnerability_idx`~~ | `sustained_heavy_rain` |
| 19 | `monsoon_phase` | `monsoon_phase` |
| 20 | `district_encoded` | `district_encoded` |

**Net result**: Same feature count (20), but 4 weak/redundant features replaced with 4 strong rainfall-derived ones.

---

## Output Files

All saved to [preprocessed/](file:///c:/Users/choud/Desktop/data/preprocessed):

| File | Size | Description |
|---|---|---|
| [train_smote.csv](file:///c:/Users/choud/Desktop/data/preprocessed/train_smote.csv) | 15.1 MB | SMOTE-balanced training set |
| [train_original.csv](file:///c:/Users/choud/Desktop/data/preprocessed/train_original.csv) | 12.7 MB | Original imbalanced training set |
| [train_weighted.csv](file:///c:/Users/choud/Desktop/data/preprocessed/train_weighted.csv) | 12.4 MB | **NEW** -- Original + sample_weight column |
| [validation.csv](file:///c:/Users/choud/Desktop/data/preprocessed/validation.csv) | 3.7 MB | Validation set (2022-2023) |
| [test.csv](file:///c:/Users/choud/Desktop/data/preprocessed/test.csv) | 3.5 MB | Test set (2024-2025) |
| [dataset_info.json](file:///c:/Users/choud/Desktop/data/preprocessed/dataset_info.json) | 1.9 KB | Features, class weights, ablation results |

---

## Validation

- `build_ml_dataset.py` ran successfully: 66,561 rows x 25 columns, 0 missing values
- `preprocess_ml_dataset.py` ran successfully: all 12 steps completed, all outputs saved
- Ablation study trained 2 RF models and empirically validated the drop decision
- Class weight parameters (`scale_pos_weight=25.94`) match the imbalance ratio (1:25.9)
