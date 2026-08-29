# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [Unreleased]

### Added
- Consolidated documentation set (`docs/API.md`, `docs/ARCHITECTURE.md`) alongside the existing setup guide.
- `CONTRIBUTING.md` with development workflow and coding conventions.

## [1.0.0] — Initial Release

### Added
- React 18 + Vite frontend: live dashboard, interactive flood map, AI prediction panel, district detail pages, historical analysis, emergency alerts, reports, and settings.
- Authentication with Admin and Regular User roles, session persistence.
- Dark mode, responsive layout, and glassmorphism UI throughout.
- FastAPI backend with SQLite persistence, JWT authentication, and REST endpoints for districts, dashboard metrics, weather, alerts, facilities, historical data, news, and prediction.
- CWC and ASDMA data scrapers producing point-in-time snapshots for river-gauge and flood-event data.
- ML scaffold (`ml/`) with a leakage-safe feature-preparation pipeline, CLI, and an experimental Random Forest baseline model.
- Deterministic fallback for `/api/predict` when no trained model is present, clearly flagged via `modelStatus`.

### Known Limitations
- River-gauge data is a snapshot, not a continuously live feed (no public CWC API).
- Only partial district coverage (18 of ~35) has a mapped CWC station.
- Bundled ML model is experimental and trained on labels requiring further ASDMA verification.
