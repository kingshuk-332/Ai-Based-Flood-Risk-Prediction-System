# Contributing to FloodPred

Thanks for your interest in improving **FloodPred — AI-Based Flood Risk Prediction & Early Warning System**. This document covers required runtimes, lockfile setup, coding and security conventions, ML artifact governance, and the CI gates every pull request must pass.

## Before You Start

For anything beyond a small bug fix or documentation correction, open an issue first describing what you want to change and why so design trade-offs can be aligned before implementation.

## Standardized Runtimes & Lockfile Setup

FloodPred standardizes local development and GitHub Actions CI on:
- **Python `3.12`** (pinned in [`.python-version`](./.python-version))
- **Node.js `22` LTS** (pinned in [`.nvmrc`](./.nvmrc))

Always run Python commands from the **repository root** and install from the committed universal PEP 508 `.lock` files (and `package-lock.json` via `npm ci`):

```bash
python -m venv .venv
.venv\Scripts\Activate.ps1   # Linux/macOS: source .venv/bin/activate

pip install -r backend/requirements.lock -r ml/requirements.lock -r requirements-dev.lock
pip check
npm ci
```

If you change direct Python dependencies in `backend/requirements.txt`, `ml/requirements.txt`, or `requirements-dev.txt`, regenerate the universal cross-platform lockfiles (`uv pip compile --universal --python-version 3.12 ...`) so Windows and Linux PEP 508 markers (`uvloop`, `cffi`, `colorama`) remain intact. See [docs/SETUP.md](./docs/SETUP.md) for full environment setup.

## Development Workflow & Required CI Gates

1. Create a focused branch off `main`:
   ```bash
   git checkout -b fix/short-description   # or feat/short-description
   ```
2. Write or update tests first (TDD) covering both happy paths and failure/security boundaries.
3. Run **all local quality, security, bundle, and browser gates** before opening a PR (mirroring [`.github/workflows/ci.yml`](./.github/workflows/ci.yml)):

   ```bash
   # 1. Frontend ESLint (zero warnings allowed)
   npx eslint . --max-warnings=0

   # 2. Production Vite bundle & chunk/modulepreload size budgets (bundle-baseline.json)
   npx vite build
   npm run check:size

   # 3. Supply-chain audit & ExcelJS OOXML round-trip check
   npm audit --omit=dev --audit-level=high
   node e2e/check_npm_audit_allowlist.mjs
   node e2e/verify_xlsx_export.mjs

   # 4. Backend & ML pytest suite (deterministic + randomized, strict sklearn version check)
   pytest backend/tests ml/tests -q -p no:randomly -W error::sklearn.exceptions.InconsistentVersionWarning
   pytest backend/tests ml/tests -q -p randomly -W error::sklearn.exceptions.InconsistentVersionWarning

   # 5. Playwright Chromium E2E smoke suites (CSP Tier (i), lazy vendor chunks & session migration)
   python e2e/csp_smoke.py
   python e2e/lazy_chunks_smoke.py
   python e2e/storage_migration_smoke.py
   ```

4. Commit with a clear conventional message (`fix:`, `feat:`, `docs:`, `test:`, `chore:`) and open a PR against `main`.

## Coding & Security Conventions

### Frontend (`src/`, `scripts/`, `vite.config.js`)
- **Functional React 18 + Lazy Routes**: Co-locate route pages in `src/pages/` (loaded via `lazyWithRetry` + `ChunkErrorBoundary` in `src/App.jsx`) and reusable UI pieces in `src/components/`. Keep API calls inside `src/services/` so both Bearer (`floodpred_auth`) and opt-in `HttpOnly` cookie + CSRF (`VITE_AUTH_COOKIE_MODE=true`) modes work uniformly.
- **Strict Tier `(i)` CSP Compliance (Zero `'unsafe-inline'`)**: Production enforces `script-src 'self'`, `style-src 'self' https://fonts.googleapis.com`, `style-src-elem 'self' https://fonts.googleapis.com`, and `style-src-attr 'none'`. Never introduce inline `<script>`/`<style>` tags, HTML `style="..."` string attributes, `setAttribute('style', ...)`, or external CDN stylesheets; use Tailwind utility classes or React CSSOM `style={{ ... }}` objects. Keep `scripts/csp-policy.mjs`, `backend/security_headers.py`, and `docs/deploy/nginx.conf.example` in exact parity.
- **Lazy Vendor Chunk Budgets**: Heavy libraries (`exceljs`, `apexcharts`, `jspdf`, `recharts`, `leaflet`) must remain dynamically imported or isolated to route-specific chunks and never preloaded in `dist/index.html`. Keep `recharts` pinned to exact `"2.15.4"` per [docs/SECURITY.md](./docs/SECURITY.md).

### Backend (`backend/`)
- **Thin Routers & Strict Schemas**: Keep route modules focused on HTTP concerns, define all request/response contracts with Pydantic v2 models in `backend/schemas/`, and protect state-changing/sensitive endpoints with `backend/rate_limit.py`.
- **Specific Exception Handling**: Catch explicit exception types (`SQLAlchemyError`, `httpx.HTTPError`, `ValueError`, `ScraperError`) with structured `logger` diagnostics — never add bare `except:` / `except Exception:` blocks or `# noqa` suppressions.
- **Hermetic Tests**: All backend tests run against the isolated temporary SQLite fixture in `backend/tests/conftest.py` and must never create or touch `backend/floodguard.db` or seed hardcoded credentials in production code.
- **Data Provenance Transparency**: Endpoints backed by live external streams or feature approximations must surface explicit provenance fields (`isLive`, `reason`, `inputQuality`, `approximatedFeatures`, `warnings`, `isMock`).

### Machine Learning (`ml/`) & Artifact Governance
- **Sole Canonical Trainer**: Only `python -m ml.train_from_preprocessed` may write `ml/artifacts/experimental_baseline.joblib`, its constant-time verified sidecar `experimental_baseline.joblib.sha256` (`ml.artifact.save_canonical_artifact`), and `experimental_baseline_metrics.json`. Experimental or raw-CSV scripts (`ml/pipeline.py`, `ml/cli.py`) must write separate filenames and never overwrite the served artifact.
- **Leakage & District Discipline**: Normalise all district inputs through `ml/district.py::normalize_district` (failing fast on unknown districts rather than encoding `-1`), reindex per-district histories onto contiguous daily calendars (`freq="D"`) before computing lags/rolling windows, and calibrate SMOTE-trained tree probabilities on the held-out temporal validation split (`FrozenEstimator` sigmoid Platt scaling).
- **Honest `EXPERIMENTAL` Status**: Preserve `status="EXPERIMENTAL"` across artifacts, APIs, and documentation unless ASDMA label coverage is independently reconciled and rare-event precision meets operational early-warning standards.

## Pull Request Checklist

- [ ] Focused diff with tests covering new behaviour and edge cases
- [ ] Zero ESLint warnings, clean `vite build`, and `npm run check:size` within budget
- [ ] `pytest` passing under `-W error::sklearn.exceptions.InconsistentVersionWarning`
- [ ] Playwright E2E smoke checks passing when touching CSP, auth/session storage, routing, or chunk splitting
- [ ] Relevant documentation (`README.md`, `backend/README.md`, `ml/README.md`, `docs/*.md`, `CHANGELOG.md`) updated in the same PR

## Code of Conduct

Be respectful, constructive, and rigorous. FloodPred addresses disaster-management workflows — treat security, reproducibility, and honesty about data and model limitations as first-class engineering requirements.
