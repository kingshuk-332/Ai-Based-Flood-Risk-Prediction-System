"""Rebuild the model's preprocessed train/val/test splits to include
river discharge, humidity, temperature, and soil moisture alongside the
existing rainfall + static geography features.

Mirrors the structure already shipped in ml/preprocessed/ so
ml/train_from_preprocessed.py (feature-list-agnostic — it just reads
dataset_info.json["feature_columns"]) works unchanged against the output.

INPUT
-----
- dataset/assam_flood_ml_dataset.csv          (existing rainfall+geo+label)
- dataset/Assam_Weather_Historical.csv        (from backfill_open_meteo.py)
- dataset/Assam_River_Historical.csv          (from backfill_open_meteo.py)

OUTPUT (written to --out-dir, default ml/preprocessed_v2/ so nothing live
is overwritten until you've checked it)
-----------------------------------------------------------------------
- train_smote.csv, train_weighted.csv, train_original.csv, validation.csv, test.csv
- scaler_params.json, dataset_info.json, district_label_mapping.json

METHODOLOGY (matches what dataset_info.json documents for the original
build, so results stay comparable)
-------------------------------------------------------------------------
- Temporal split: train 2015-2021, val 2022-2023, test 2024-2025 —
  never randomly shuffled, so no future leaking into training.
- New engineered features per new source (river discharge, humidity,
  temperature, soil moisture), same pattern already used for rainfall:
  raw value, 1-day lag, 3-day rolling mean, 7-day rolling mean.
- StandardScaler fit on train_original ONLY, then applied to val/test —
  fitting on val/test would leak their distribution into "unseen" data.
- SMOTE (sampling_strategy=0.35) applied to train only, after scaling,
  never to val/test — oversampling test data invalidates evaluation.
- LabelEncoding for district (matches original — tree models only; if
  you ever train Logistic Regression/ANN, one-hot district separately).

HONEST LIMITS
-------------
- River discharge is Open-Meteo's *modelled* value (m3/s), not a CWC
  staff-gauge reading (m) — real and historical, but a different metric
  than "water level" as commonly understood. Label it as discharge
  everywhere, don't silently rename it "water level".
- Not executed in this sandbox (no network access to run it against the
  real CSVs end-to-end) — reviewed for correctness, run and inspect the
  printed row counts / date ranges before trusting it for training.

USAGE
-----
    pip install pandas numpy scikit-learn imbalanced-learn --break-system-packages
    python rebuild_preprocessed_with_extra_features.py
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler, LabelEncoder

NEW_SOURCES = {
    "river_discharge_m3s": "Assam_River_Historical.csv",
    "humidity_pct": None,  # comes from the weather file, handled together below
}

WEATHER_COLS = ["temperature_c", "humidity_pct", "soil_moisture_pct"]
RIVER_COLS = ["river_discharge_m3s"]
NEW_RAW_COLS = WEATHER_COLS + RIVER_COLS


def add_rolling_features(df: pd.DataFrame, col: str) -> pd.DataFrame:
    """Same lag/rolling pattern already used for rainfall_mm, applied per
    district so no cross-district leakage."""
    grouped = df.groupby("district", group_keys=False)[col]
    df[f"{col}_lag_1d"] = grouped.shift(1)
    df[f"{col}_rolling_3d"] = grouped.transform(lambda s: s.rolling(3, min_periods=1).mean())
    df[f"{col}_rolling_7d"] = grouped.transform(lambda s: s.rolling(7, min_periods=1).mean())
    return df


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--base", default="dataset/assam_flood_ml_dataset.csv")
    parser.add_argument("--weather", default="dataset/Assam_Weather_Historical.csv")
    parser.add_argument("--river", default="dataset/Assam_River_Historical.csv")
    parser.add_argument("--out-dir", default="ml/preprocessed_v2")
    parser.add_argument("--smote-strategy", type=float, default=0.35, help="matches original build")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    base = pd.read_csv(args.base, parse_dates=["date"])
    weather = pd.read_csv(args.weather, parse_dates=["date"])
    river = pd.read_csv(args.river, parse_dates=["date"])

    for name, frame in (("base", base), ("weather", weather), ("river", river)):
        frame["district"] = frame["district"].astype("string").str.strip().str.lower()

    merged = base.merge(weather, on=["date", "district"], how="left").merge(
        river, on=["date", "district"], how="left"
    )

    missing = merged[NEW_RAW_COLS].isna().any(axis=1).sum()
    if missing:
        print(f"WARNING: {missing}/{len(merged)} rows missing weather/river data after merge "
              f"(likely date-range mismatch between base and backfill CSVs) — these get "
              f"median-imputed per district below, but check date coverage first.")

    merged = merged.sort_values(["district", "date"]).reset_index(drop=True)
    for col in NEW_RAW_COLS:
        merged[col] = merged.groupby("district")[col].transform(lambda s: s.fillna(s.median()))
        merged = add_rolling_features(merged, col)

    # Match existing column names already in assam_flood_ml_dataset.csv
    merged = merged.rename(columns={
        "Mean_Elevation_m": "Mean_Elevation_m", "Mean_Slope_deg": "Mean_Slope_deg",
        "River_Density": "River_Density",
    })

    # --- reproduce the rest of the existing engineered features (already
    # present in assam_flood_ml_dataset.csv, just carried through) ---
    engineered_new_cols = []
    for col in NEW_RAW_COLS:
        engineered_new_cols += [col, f"{col}_lag_1d", f"{col}_rolling_3d", f"{col}_rolling_7d"]

    existing_features = [
        "month", "rainfall_mm", "rainfall_lag_1d", "rainfall_lag_2d", "rainfall_lag_3d",
        "rainfall_lag_7d", "rainfall_rolling_3d", "rainfall_rolling_7d", "rainfall_max_7d",
        "dry_days_7d", "consecutive_rainy_days", "rainfall_percentile",
        "Mean_Elevation_m", "Mean_Slope_deg", "River_Density",
    ]
    missing_existing = [c for c in existing_features if c not in merged.columns]
    if missing_existing:
        raise SystemExit(f"Base dataset missing expected columns: {missing_existing}. "
                          f"Check --base points at the right file.")

    merged["rainfall_change_1d"] = merged["rainfall_mm"] - merged["rainfall_lag_1d"]
    merged["is_heavy_rain"] = (merged["rainfall_mm"] > 64.5).astype(int)
    merged["sustained_heavy_rain"] = ((merged["rainfall_rolling_7d"]) > 30).astype(int)
    month = merged["date"].dt.month
    merged["monsoon_phase"] = np.select(
        [month.isin([5, 6]), month.isin([7, 8]), month.isin([9, 10, 11])], [0, 1, 2], default=0
    )

    encoder = LabelEncoder()
    merged["district_encoded"] = encoder.fit_transform(merged["district"])
    district_mapping = {str(i): name for i, name in enumerate(encoder.classes_)}

    feature_columns = existing_features + [
        "rainfall_change_1d", "is_heavy_rain", "sustained_heavy_rain", "monsoon_phase",
        "district_encoded",
    ] + engineered_new_cols

    target = "flood_event_today"
    if target not in merged.columns:
        raise SystemExit(f"Base dataset missing target column '{target}'.")

    keep = feature_columns + [target, "date"]
    data = merged[keep].dropna(subset=feature_columns + [target]).reset_index(drop=True)

    train = data[data.date.dt.year <= 2021].drop(columns="date")
    val = data[(data.date.dt.year >= 2022) & (data.date.dt.year <= 2023)].drop(columns="date")
    test = data[data.date.dt.year >= 2024].drop(columns="date")

    if train.empty or val.empty or test.empty:
        raise SystemExit(f"Temporal split produced an empty set: "
                          f"train={len(train)} val={len(val)} test={len(test)} — check date coverage.")

    scale_cols = [
        "rainfall_mm", "rainfall_lag_1d", "rainfall_lag_2d", "rainfall_lag_3d", "rainfall_lag_7d",
        "rainfall_rolling_3d", "rainfall_rolling_7d", "rainfall_max_7d", "rainfall_percentile",
        "Mean_Elevation_m", "Mean_Slope_deg", "River_Density", "rainfall_change_1d",
    ] + engineered_new_cols  # scale every new raw/lag/rolling column too

    scaler = StandardScaler()
    train_scaled = train.copy()
    train_scaled[scale_cols] = scaler.fit_transform(train[scale_cols])
    val_scaled, test_scaled = val.copy(), test.copy()
    val_scaled[scale_cols] = scaler.transform(val[scale_cols])
    test_scaled[scale_cols] = scaler.transform(test[scale_cols])

    # class-weighted version (no resampling, just scaled)
    train_weighted = train_scaled.copy()

    try:
        from imblearn.over_sampling import SMOTE
    except ImportError as exc:
        raise SystemExit(
            "imbalanced-learn not installed. Run: pip install imbalanced-learn --break-system-packages"
        ) from exc

    X_train = train_scaled.drop(columns=target)
    y_train = train_scaled[target]
    pos_rate = y_train.mean()
    if pos_rate == 0 or pos_rate == 1:
        raise SystemExit("Training target has only one class after split — cannot SMOTE.")
    smote = SMOTE(sampling_strategy=args.smote_strategy, random_state=42)
    X_res, y_res = smote.fit_resample(X_train, y_train)
    train_smote = pd.concat([X_res, y_res], axis=1)

    train.to_csv(out_dir / "train_original.csv", index=False)
    train_weighted.to_csv(out_dir / "train_weighted.csv", index=False)
    train_smote.to_csv(out_dir / "train_smote.csv", index=False)
    val_scaled.to_csv(out_dir / "validation.csv", index=False)
    test_scaled.to_csv(out_dir / "test.csv", index=False)

    scaler_params = {
        "feature_names": scale_cols,
        "means": scaler.mean_.tolist(),
        "stds": scaler.scale_.tolist(),
    }
    (out_dir / "scaler_params.json").write_text(json.dumps(scaler_params, indent=2))
    (out_dir / "district_label_mapping.json").write_text(json.dumps(district_mapping, indent=2))

    from sklearn.utils.class_weight import compute_class_weight
    weights = compute_class_weight("balanced", classes=np.array([0, 1]), y=y_train)
    dataset_info = {
        "feature_columns": feature_columns,
        "target_column": target,
        "scaled_columns": scale_cols,
        "total_features": len(feature_columns),
        "train_rows_smote": len(train_smote),
        "train_rows_original": len(train),
        "train_rows_weighted": len(train_weighted),
        "val_rows": len(val),
        "test_rows": len(test),
        "split_strategy": "temporal (train:2015-2021, val:2022-2023, test:2024-2025)",
        "smote_strategy": args.smote_strategy,
        "scaler": "StandardScaler",
        "class_weights": {
            "sklearn_balanced": {"0": round(float(weights[0]), 6), "1": round(float(weights[1]), 6)},
        },
        "new_features_added": engineered_new_cols,
        "new_feature_source_note": (
            "river_discharge_m3s is Open-Meteo modelled river discharge (m3/s), NOT a CWC "
            "staff-gauge water level in metres — different metric, still real and historical."
        ),
        "encoding_note": (
            "district_encoded uses LabelEncoding — appropriate for tree-based models "
            "(RF, XGBoost, LightGBM, CatBoost) only. For Logistic Regression or ANN/MLP, "
            "create a separate preprocessing path with One-Hot Encoding for district."
        ),
    }
    (out_dir / "dataset_info.json").write_text(json.dumps(dataset_info, indent=2))

    print(json.dumps({
        "train_original": len(train), "train_weighted": len(train_weighted),
        "train_smote": len(train_smote), "val": len(val), "test": len(test),
        "total_features": len(feature_columns), "out_dir": str(out_dir),
    }, indent=2))
    print(
        "\nInspect the files in", out_dir,
        "\nIf they look right, retrain with:\n"
        f"  python ml/train_from_preprocessed.py  # after pointing PREP at {out_dir}, "
        "or copy these files over ml/preprocessed/ once verified."
    )


if __name__ == "__main__":
    main()
