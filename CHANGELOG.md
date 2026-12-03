# Changelog

All notable security, ML integrity, API contract, and frontend hardening changes to **FloodPred** are documented in this file.

## [Unreleased] — Audit Follow-Up (`fix/audit-followup`)

### 🛡️ Browser-Verified CSP, Cookie Auth & Multi-Worker Security (`R1`, `R2`, `R4`)

- **Build-Time Configurable Content-Security-Policy & HTTP Security Headers (`R1`)**:
  - Replaced static `index.html` `<meta>` CSP with a build/dev-time Vite `transformIndexHtml` generator (`vite.config.js::buildCspPolicy`) reading space-separated `VITE_CSP_CONNECT_SRC` and automatically stripping `http://localhost:8000`, `http://127.0.0.1:8000`, and `ws://localhost:5173` from production bundles unless explicitly configured.
  - Added `SecurityHeadersMiddleware` (`backend/security_headers.py`) and `docs/deploy/nginx.conf.example` enforcing HTTP-only `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=(self)`.
  - Added `/live-monitoring` and `/historical` SPA route aliases and full 12-page headless Chromium Playwright verification (`e2e/csp_smoke.py` + `docs/verification/csp/*.png`) with negative inline-XSS and disallowed-`fetch` enforcement checks.
- **Opt-In `HttpOnly` Cookie Auth, Double-Submit CSRF & Storage Migration Suite (`R2`)**:
  - Added opt-in `AUTH_COOKIE_MODE` (`backend/config.py`) and `VITE_AUTH_COOKIE_MODE` (`src/lib/runtimeConfig.js`) while keeping Bearer `localStorage` mode as the backwards-compatible default (`false`).
  - When enabled, `/api/auth/login` and `/api/auth/register` set `floodpred_session` (`HttpOnly`, `SameSite=Lax`, `Secure` outside `development`) and `floodpred_csrf` (`secrets.token_urlsafe(32)`), `get_current_user` honours Bearer precedence while enforcing constant-time `X-CSRF-Token` double-submit checks (`HTTP 403`) on cookie-authenticated `POST`/`PUT`/`PATCH`/`DELETE` requests, `POST /api/auth/logout` clears both cookies, and wildcard `CORS_ORIGINS="*"` is rejected at startup.
  - Added 6-case Playwright Chromium verification (`e2e/storage_migration_smoke.py`) covering `floodguard_auth -> floodpred_auth` session migration, malformed JSON resilience, logout cleanup, `401` storage eviction, and cookie-mode token omission.
- **Atomic Multi-Worker Redis Rate Limiter & Graceful Degradation (`R4`)**:
  - Added `RedisRateLimiter` (`backend/rate_limit.py`, `redis==8.2.0`) executing an atomic sorted-set (`ZSET`) sliding-window Lua script (`EVAL`) with injectable clock support and `<= 100 ms` socket/connect timeouts (`0.08s`, zero retries).
  - Configured automatic degradation to `InMemoryRateLimiter` (never failing open to unlimited traffic) whenever Redis is unreachable at startup or mid-flight, surfacing `rateLimiterBackend` and `rateLimiterDegraded` on `GET /api/health`.
  - Added `docker-compose.yml` (`redis:7-alpine`), parametrised `InMemoryRateLimiter` + `RedisRateLimiter` contract/outage tests, and a 3-worker OS process proof (`e2e/r4_multiworker_proof.py`).

### ⚙️ Supply-Chain Remediation, Universal Python 3.12 Lockfiles & Matrix CI (`R3`, `R5`)

- **Standardized Python `3.12`, Universal PEP 508 Lockfiles & Matrix CI (`R3`)**:
  - Standardized project runtimes on **Python `3.12`** (`.python-version`) and **Node.js `22` LTS** (`.nvmrc`), documented in `README.md`.
  - Generated cross-platform universal lockfiles (`backend/requirements.lock`, `ml/requirements.lock`, `requirements-dev.lock`) via `uv pip compile --universal --python-version 3.12`, preserving PEP 508 platform markers (`sys_platform == 'win32'`, `sys_platform != 'win32'`, `platform_python_implementation != 'PyPy'`).
  - Upgraded `.github/workflows/ci.yml` to read `.python-version` and `.nvmrc`, execute `pytest` across an `[ubuntu-latest, windows-latest]` OS matrix from `.lock` files with `pip check` and `-W error::sklearn.exceptions.InconsistentVersionWarning`, and run `npm audit --omit=dev --audit-level=high`, `e2e/check_npm_audit_allowlist.mjs`, `e2e/verify_xlsx_export.mjs`, `e2e/csp_smoke.py`, and `e2e/storage_migration_smoke.py` in headless Chromium.
- **Frontend `npm audit` Triage & `xlsx` -> `exceljs` Migration (`R5`)**:
  - Replaced unmaintained `xlsx@0.18.5` (GHSA-4r6h-8v6p-xvw6, GHSA-5pgg-2g8v-p4x9) with dynamically imported `exceljs@^4.4.0` in `src/lib/export.js` (`export-vendor` lazy chunk), verified via automated workbook round-trip test `e2e/verify_xlsx_export.mjs`.
  - Upgraded `jspdf@^4.2.1`, `axios@^1.22.0`, `react-router-dom@^7.18.7`, `vite@^6.4.6`, and `"uuid": "^11.1.1"` override, reducing `npm audit --omit=dev` from `7` (`1 critical, 4 high, 2 moderate`) to **`0` vulnerabilities** (and full `npm audit` from `17` to **`0`**). Added `docs/SECURITY.md` and `e2e/check_npm_audit_allowlist.mjs`.

---

## Audit Hardening (`fix/audit-hardening`)

### ⚠️ Breaking Changes

- **`POST /api/predict` Request Field Rename (`B5`)**: Renamed ambiguous `riverLevel` to **`riverDischargeM3s`** ($m^3/s$, matching the model's `river_discharge_m3s` feature). `riverLevel` is retained as a **deprecated alias** for one release so existing callers continue working during migration.
- **Unknown District Rejections (`B3`)**: `POST /api/predict` now returns **`HTTP 422 Unprocessable Entity`** when `district` cannot be resolved to one of Assam's 33 canonical districts (previously encoded unknown districts silently as `-1`).
- **Fail-Closed `503` on Missing/Invalid ML Artifact (`B4`)**: `POST /api/predict` now fails closed with **`HTTP 503 Service Unavailable`** (`{"modelStatus": "Artifact Invalid", "isMock": false}`) whenever `ml/artifacts/experimental_baseline.joblib` or its `.sha256` sidecar is missing, corrupt, or fails schema validation. Heuristic mock fallback is served **only** when `ALLOW_MOCK_FALLBACK=true` is explicitly configured (returning `"isMock": true`).
- **Unknown Live Telemetry District Returns `404` (`B11`)**: `GET /api/predict/live/{district_id}` now returns **`HTTP 404 Not Found`** for unknown `district_id` values instead of silently substituting Guwahati coordinates.
- **Strict JWT `typ` Separation & Single-Use Resets (`B1`, `B2`)**:
  - Access tokens now include `"typ": "access"` and password-reset tokens include `"typ": "password_reset"`. Protected API routes (`get_current_user`) reject reset tokens with **`HTTP 401`**, and `POST /api/auth/reset-password` rejects access tokens with **`HTTP 400`**.
  - Password resets record `users.password_changed_at` and validate sub-second `iat` claims, making reset tokens strictly **single-use** and immediately revoking pre-reset access tokens.
- **Startup Secret & Production Seed Guards (`B7`)**:
  - Outside `ENVIRONMENT=development`, application startup raises `ValueError` if `SECRET_KEY` is the default placeholder or `< 32` characters.
  - `python -m backend.seed` no longer seeds hardcoded `admin123` / `user123` passwords: in `production` (`ENVIRONMENT=production`), `SEED_ADMIN_PASSWORD` is mandatory (exits `1` if unset) and the demo `user` account is omitted; in non-production, strong one-time random passwords are generated if `SEED_*_PASSWORD` env vars are unset.
  - Frontend hardcoded demo accounts are restricted to `import.meta.env.DEV` and stripped from production builds (`npx vite build`).

### 🛡️ Security & Authentication

- **Input Validation & Safe Transactional Emails (`B8`)**: Enforced `EmailStr` (`<= 120` chars), username allowlist regex `^[A-Za-z0-9_.-]{3,50}$`, password cap (`8–128` chars), case-insensitive username/email uniqueness (`HTTP 409`), `html.escape()` on all email template fields, CR/LF header sanitization, and redaction of secret reset URLs/tokens from server logs.
- **Isolated Rate Limiting & Trusted Proxies (`B10`)**: Added `backend/rate_limit.py` (`RateLimiterBackend` protocol + `InMemoryRateLimiter` with injectable clock), isolating buckets per endpoint (`login` keyed by `(ip, username)` plus per-IP ceiling, `register`, `forgot_password`, `reset_password`, `predict`, `predict_live`), returning `Retry-After` headers on `HTTP 429`, and honouring `X-Forwarded-For` solely from `TRUSTED_PROXIES`.
- **Strict Content-Security-Policy & Branding Unification (`B20`)**:
  - Added strict `<meta http-equiv="Content-Security-Policy" ...>` in `index.html` (`default-src 'self'; script-src 'self'; object-src 'none'`).
  - Completed `FloodGuard` -> **`FloodPred`** rename across backend title, email templates, `package.json` (`"name": "floodpred"`), documentation, and browser `localStorage` keys (`floodpred_auth` with automatic one-time migration from legacy `floodguard_auth` in `src/context/AuthContext.jsx`).
- **CORS Origin Parsing (`B17`)**: `parse_cors_origins` strips whitespace and ignores empty comma-separated entries in `CORS_ORIGINS`.

### 🤖 Machine Learning, Calibration & Prediction Honesty

- **Canonical District Normalisation (`B3`)**: Added `ml/district.py::normalize_district` resolving all 33 `DISTRICTS_SEED` slugs, display names, and CWC/historical aliases identically across `predict.py`, `ml/pipeline.py`, `ml/api.py`, and `cwc_scraper.py`.
- **Daily Calendar Reindexing, Leakage Guards & Calibration (`B13`)**: Reindexed per-district time series onto contiguous daily calendars (`freq="D"`) prior to lag/diff/rolling computation, replaced deprecated `Timestamp.utcnow()` with `Timestamp.now("UTC")`, calibrated `HistGradientBoostingClassifier` probabilities via validation Platt scaling, and kept model status honestly labelled **`EXPERIMENTAL`**.
- **SHA-256 Sidecar & Canonical Schema v1.0 (`B4`)**: Added `ml/artifact.py::load_artifact` verifying `experimental_baseline.joblib.sha256` before `joblib.load`, validating all canonical keys and `sklearn_version`, caching by `(resolved_path, mtime_ns)`, and preventing secondary scripts from overwriting the canonical artifact.
- **Monotonic Risk Blending & Feature Quality Metadata (`B5`)**: Unified `_category` and `riskThresholds`, removed forced July (`month=7`) overrides in favour of real month + `"off-season input"` warnings outside May–October, added optional multi-day history inputs with `inputQuality` (`"complete"` vs `"approximated"`) and `approximatedFeatures`, and exposed `rawModelProbability`, `physicalFactor` (`0.55` weight), and `mlFactor` (`0.45` weight).
- **Threadpool Inference & Input Bounds (`B9`)**: Cached artifact loading, offloaded CPU inference via `anyio.to_thread.run_sync` through a cached single-thread `ThreadpoolController` (measured 17.6 ms avg per cached sequential request, 6x faster than uncached reloads and roughly 10x faster than the ~180 ms cold baseline), bounded `rainfall <= 2500` mm and `riverDischargeM3s <= 150000` $m^3/s$ (`HTTP 422`), and rate-limited `/api/predict*`.
- **Validated Live Telemetry & UI Provenance (`B11`)**: Added strict HTTP status and JSON schema checks plus 5-minute TTL caching across `live_weather.py`, `live_river.py`, and `/api/predict/live/{district_id}`, exposing `isLive` and `reason` and rendering **NOT LIVE / Fallback** badges in the UI.

### ⚙️ Reproducibility, Database, Performance & Developer Experience

- **Hermetic Pytest Fixtures (`B6`)**: Added `backend/tests/conftest.py` binding tests and app lifespan to an isolated temporary SQLite DB with a strict guard asserting `backend/floodguard.db` is never created or modified, plus per-test rate-limit resets.
- **Pinned `scikit-learn`, Lockfiles & CI (`B12`)**: Pinned `scikit-learn==1.9.1` matching `experimental_baseline.joblib`, split test tools into `requirements-dev.txt`, generated clean transitive `backend/requirements.lock` and `ml/requirements.lock`, and added `.github/workflows/ci.yml` enforcing `npx eslint . --max-warnings=0`, `npx vite build`, and `pytest -W error::sklearn.exceptions.InconsistentVersionWarning`.
- **Frontend Bundle Splitting (`B14`)**: Converted all 20 route pages in `src/App.jsx` to `React.lazy` + `<Suspense>`, split Rollup vendor chunks in `vite.config.js`, and dynamically imported `jspdf` and `xlsx`, cutting initial entry JS from `1,850.23 kB` to `~252.7 kB` with zero chunks `> 500 kB`.
- **Environment & Seed Documentation (`B15`, `B16`)**: Documented all runtime variables in `.env.example` and `docs/SETUP.md`, and logged exact missing file paths when `database_raw/` inputs are absent during `python -m backend.seed`.
- **Specific Exception Handling & Time-Series Indexes (`B18`, `B19`)**: Replaced broad `except Exception` blocks across backend routers/scrapers with specific error classes + logging, and added `timestamp` and `(station_id, timestamp)` indexes on `water_level_readings` with idempotent startup migrations.
