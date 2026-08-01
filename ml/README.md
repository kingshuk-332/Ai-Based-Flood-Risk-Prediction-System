# FloodGuard Assam ML scaffold

This folder is ready for the real, labelled dataset. It does not treat the existing rainfall-only files as flood labels.

## Install and run

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r ml\requirements.txt
python -m ml.cli prepare assam_flood_training_raw.csv --output assam_flood_training_ready.csv
python -m ml.cli train assam_flood_training_raw.csv --model ml\artifacts\flood_model.joblib
uvicorn ml.api:app --reload --port 8000
```

The API exposes `POST /predict` and `GET /health`. Before a saved model exists, `/predict` returns `modelStatus: "mock_untrained"`; this is only for frontend integration and must not be presented as a trained forecast.

## Required input columns

`date`, `district`, and `rainfall_1d_mm` are minimum fields. To train, also supply `flood_event_today` (0/1 from ASDMA) and `label_coverage_today` (1 when ASDMA reporting was available). Add `water_level_m`, `warning_level_m`, `danger_level_m`, and `basin` when available.

The prepare command creates leakage-safe rolling rainfall and river-level features. It never converts missing readings to zero, and it rejects duplicate district-day rows, invalid dates, and negative rainfall.

## Experimental baseline

`data improved.zip` includes a complete 2015–2025 dataset with prebuilt labels, but those labels still require ASDMA coverage verification. To create a demonstration-only 72-hour Random Forest benchmark, run:

```powershell
python -m ml.train_experimental_baseline
```

This writes a model and metrics to `ml/artifacts/` marked `experimental_unverified_labels`. It is not an operational early-warning model.

To expose that experimental artifact through the API during a demo, set the model path before starting Uvicorn:

```powershell
$env:FLOOD_MODEL_PATH = 'ml/artifacts/experimental_baseline.joblib'
uvicorn ml.api:app --reload --port 8000
```
