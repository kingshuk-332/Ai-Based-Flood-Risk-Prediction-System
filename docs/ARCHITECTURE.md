# Architecture

## System Overview

```
┌─────────────────────┐        HTTP/JSON        ┌──────────────────────┐
│   React Frontend     │ ───────────────────────▶│   FastAPI Backend     │
│   (Vite, Tailwind)   │◀─────────────────────────│   (backend/)           │
└─────────────────────┘                          └───────────┬──────────┘
        │  VITE_USE_BACKEND=false                            │
        ▼                                                    ▼
┌─────────────────────┐                          ┌──────────────────────┐
│  Bundled dummy data   │                          │  SQLite (floodguard.db)│
│  (src/data/*.js)       │                          └───────────┬──────────┘
└─────────────────────┘                                          │
                                                                  ▼
                                                    ┌──────────────────────┐
                                                    │  ML model (joblib)     │
                                                    │  (ml/artifacts/)        │
                                                    └──────────────────────┘
```

The frontend is deliberately decoupled from the backend via the `VITE_USE_BACKEND` flag: every service module in `src/services/` can serve either bundled dummy data or a live API response behind the same interface, so the UI layer never needs to know which source it's talking to.

## Data Flow

1. **Ingestion** — `backend/scrapers/cwc_scraper.py` and `backend/scrapers/asdma_scraper.py` pull river-gauge and flood-event data from external sources into snapshot files (e.g. `backend/scrapers/cwc_snapshot_*.json`).
2. **Seeding** — `python -m backend.seed` loads district metadata, station data, snapshots, and demo accounts into SQLite.
3. **Serving** — FastAPI routers in `backend/routers/` expose that data as REST endpoints, computing derived values (risk category, dashboard aggregates) in `backend/risk.py`.
4. **Prediction** — `backend/routers/predict.py` loads a trained model from `FLOOD_MODEL_PATH` if present, otherwise falls back to a deterministic heuristic, and always reports which mode it used via `modelStatus`.
5. **Presentation** — the React frontend consumes the API (or dummy data) through `src/services/`, rendering the dashboard, map, and prediction UI.

## ML Pipeline

The `ml/` package is a standalone data-prep and training scaffold, independent of the backend's runtime prediction fallback:

- `ml/build_enriched_dataset.py` / `ml/rebuild_preprocessed_with_extra_features.py` — feature engineering over raw rainfall, river, and static DEM data in `dataset/`
- `ml/pipeline.py` / `ml/cli.py` — leakage-safe rolling-feature preparation and training entry points
- `ml/train_experimental_baseline.py` — trains a demonstration Random Forest baseline
- `ml/api.py` — a standalone FastAPI service exposing `POST /predict` for local model testing, separate from the main backend

Trained artifacts and their metrics land in `ml/artifacts/`, tagged (e.g. `experimental_baseline`) to make clear which are demonstration models versus production-ready ones.

## Known Limitations

These are documented deliberately rather than left implicit, so anyone deploying this system understands exactly what they're relying on:

- **River-gauge data is a snapshot, not a live feed.** India's Central Water Commission flood portal has no public API; `cwc_scraper.py` captures a point-in-time snapshot (see in-file comments for what genuinely-live ingestion would require — browser automation, or substituting Open-Meteo's Flood API for a different metric).
- **Station coverage is partial.** Only 18 of Assam's ~35 districts have a CWC station mapped cleanly to them. The remainder use a rainfall-only heuristic risk estimate.
- **The bundled ML model is experimental.** It is trained on labels that still require ASDMA coverage verification, and is explicitly not presented as an operational early-warning model.
- **The `/api/predict` fallback is a heuristic, not a forecast.** It exists to keep frontend development unblocked before a trained model is available, and always reports its `modelStatus` so it cannot be mistaken for a verified prediction.

## Security Notes

- Change `SECRET_KEY` before deploying anywhere beyond a local machine — it signs JWTs.
- `CORS_ORIGINS` should be restricted to known frontend origins in any non-local deployment.
- SQLite (`backend/floodguard.db`) is suitable for development and small deployments; a production deployment serving real disaster-response traffic should migrate to a managed relational database with backups and connection pooling.
