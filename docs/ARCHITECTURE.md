# 🏛️ System Architecture Specification

## 1. High-Level Architecture Overview

FloodPred Assam is engineered as a decoupled disaster management platform delivering real-time flood monitoring, hydrological risk simulation, and early warning intelligence across Assam's 33 districts.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                            REACT FRONTEND (Vite 6)                          │
│  - 20 Lazy Routes + ChunkErrorBoundary + Gzip Bundle Budgets (check:size)   │
│  - Tier (i) Zero-'unsafe-inline' Content-Security-Policy (csp-policy.mjs)   │
│  - React-Leaflet GIS Map (Assam Rivers, District Boundaries, CWC Gauges)    │
│  - Real-Time Hydrometric Dashboard (ApexCharts Static CSS & Recharts 2.15.4)│
│  - Explainable AI Risk Simulator & On-Demand ExcelJS / jsPDF Exports        │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ HTTP / JSON REST APIs
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          FASTAPI BACKEND SERVICE                            │
│  - Async SQLAlchemy ORM & Idempotent Startup Migrations (`backend/database`)│
│  - Dual-Mode Auth (Bearer JWT + Opt-In HttpOnly Cookie / Double-Submit CSRF)│
│  - Atomic Redis Lua ZSET / Memory Rate Limiter (`backend/rate_limit.py`)    │
│  - SecurityHeadersMiddleware (`backend/security_headers.py`) + CSP Parity   │
│  - Threadpool ML Inference + Validated Live Telemetry (`predict.py`)        │
└───────────────────┬─────────────────────────────────────┬───────────────────┘
                    │                                     │
                    ▼                                     ▼
┌──────────────────────────────────────┐  ┌───────────────────────────────────┐
│     SQLITE + OPTIONAL REDIS 7        │  │       MACHINE LEARNING ENGINE     │
│  - `backend/floodguard.db` (SQLite)  │  │    (`ml/artifacts/*.joblib`)      │
│  - 33 Districts & Boundary Metadata  │  │  - HistGradientBoostingClassifier │
│  - 91 Active CWC Stations (123 Snap) │  │  - FrozenEstimator Platt Scaling  │
│  - Indexed Water Level Time Series   │  │  - SHA-256 Sidecar Verification   │
│  - Optional Redis 7 Lua ZSET Limiter │  │  - Canonical Schema v1.0 (`EXPERIMENTAL`) │
└──────────────────────────────────────┘  └───────────────────────────────────┘
```

---

## 2. Component Breakdown

### 2.1 Frontend Architecture (`src/`)

- **State Management & Session Migration**: Built around React Context (`AuthContext`, `LanguageContext`) and service facades in `src/services/`. Browser sessions are stored under `floodpred_auth` (with automatic one-time migration from legacy `floodguard_auth` so existing user sessions never break).
- **Explicit Backend vs. Demo Mode**: `src/lib/runtimeConfig.js` defaults to live backend mode (`VITE_USE_BACKEND=true`). Offline UI simulation requires explicit `VITE_USE_BACKEND=false`, which renders a visible **DEMO MODE** banner; demo credentials exist exclusively under `import.meta.env.DEV` and are stripped from production bundles.
- **Bundle Splitting, Fault Recovery & Gzip Budgets (`S2`)**: All 20 route pages load via `lazyWithRetry` + `ChunkErrorBoundary` (`Retry` UI + one-shot `sessionStorage`-guarded `vite:preloadError` reload in `src/main.jsx`) with idle hover/focus prefetching (`src/lib/chunkPrefetch.js`). Vendor bundles are explicitly partitioned into `vendor-exceljs`, `vendor-apexcharts`, `recharts`, `export-pdf`, `leaflet`, and `react`, keeping `<link rel="modulepreload">` in `dist/index.html` restricted to `react` (`0` bytes of `vendor-exceljs` or `vendor-apexcharts` preloaded). `npm run check:size` (`scripts/check-bundle-size.mjs` + `bundle-baseline.json`) enforces entry JS `<= 120 kB` gzip (`92.34 kB` baseline), non-vendor chunks `<= 150 kB` gzip, `<= +10%` vendor chunk growth, and `0` forbidden preloads. PDF and Excel exports dynamically `import('jspdf')` and `import('exceljs')` on click with visible toast error feedback on network failure.
- **Honest Telemetry Provenance**: Whenever upstream weather or river sensors fail or time out (`isLive: false`), the UI surfaces an explicit **NOT LIVE / Fallback** badge alongside the failure `reason`.

### 2.2 Backend Architecture (`backend/`)

- **FastAPI Core**: Asynchronous ASGI application with modular routers:
  - `routers/auth.py`: Validated registration/login (`EmailStr`, regex username allowlist, case-insensitive uniqueness), `/api/auth/me`, and single-use password resets.
  - `routers/predict.py`: Cached SHA-256-verified artifact loading (`ml/artifact.py`), `anyio.to_thread.run_sync` CPU offloading, monotonic risk blending, and TTL-cached live district telemetry (`/api/predict/live/{district_id}`).
  - `routers/districts.py`, `routers/dashboard.py`, `routers/alerts.py`, `routers/facilities.py`, `routers/historical.py`, `routers/news.py`, `routers/weather.py`, `routers/admin.py`: Domain endpoints with specific exception handling (`SQLAlchemyError`, `httpx.HTTPError`, `ValueError`) and structured logging.
- **Database Persistence & Indexes**: Async SQLAlchemy with `aiosqlite`. `water_level_readings` defines `(timestamp)` and composite `(station_id, timestamp)` indexes, applied automatically via idempotent startup migrations (`backend/database.py`).

---

## 3. Hydrological Data, ML Calibration & Risk Blending (`ml/` & `backend/routers/predict.py`)

### 3.1 Data Sources & Leakage-Safe Feature Engineering

1. **NASA GPM IMERG** daily precipitation (2015–2025), **Open-Meteo Archive & Flood API** weather/soil moisture and river discharge ($m^3/s$), **Assam Static DEM** geomorphology, and **ASDMA** historical flood labels.
2. **Complete Daily Calendar Reindexing**: Before computing 1-day/3-day/7-day diffs, lags, or 72-hour forward flood windows, `ml/pipeline.py` reindexes each district onto a contiguous daily calendar (`freq="D"`) so missing observations never collapse multi-day gaps into 1-day deltas.
3. **Canonical District Normalisation**: `ml/district.py::normalize_district` maps all 33 district slugs, display names, and CWC/historical aliases to `ml/preprocessed_v2/district_label_mapping.json`. Unknown districts fail fast with HTTP `422` rather than encoding `-1`.
4. **Temporal Split & Calibration**:
   - **Train**: 2015–2021 | **Validation**: 2022–2023 | **Test**: 2024–2025
   - `HistGradientBoostingClassifier` probabilities are calibrated on the validation split via sigmoid Platt scaling (`CalibratedClassifierCV(FrozenEstimator(base_model), method="sigmoid")`), and the artifact is persisted with `schema_version="1.0"`, pinned `scikit-learn` version metadata, and a `.sha256` digest verified in constant time prior to `joblib.load`. Because rare-event precision at the operating threshold requires operational human review, model status is reported transparently as **`EXPERIMENTAL`**.

### 3.2 Hybrid 0.45 ML / 0.55 Physical Stress Blend Weights

Operational `/api/predict` scores combine two monotonic signals in `[0.0, 1.0]`:

$$\text{blended\_prob} = 0.45 \times \text{mlFactor} + 0.55 \times \text{physicalFactor}$$

- **`mlFactor` (weight `0.45`)**: Piecewise-monotonic mapping of the calibrated model probability (`rawModelProbability`) aligned to the rare-event cut-offs (`moderate=0.03`, `high=0.10`, `extreme=0.25`), capturing nonlinear district elevation, slope, drainage density, and multi-day antecedent wetness learned from historical Assam floods.
- **`physicalFactor` (weight `0.55`)**: Monotonic hydrological stress function combining effective rainfall (`50%`), river discharge in $m^3/s$ (`40%`), and soil moisture saturation (`10%`). Weighting physical stress at `0.55` and ML classification at `0.45` guarantees strict monotonicity in rainfall and river discharge (higher rain or discharge never reduces risk) while preventing tree plateau artifacts under extreme or synthetic stress-test inputs.
- **Single-Source Thresholding**: Both `riskCategory` and `riskThresholds` (`3.0%` moderate, `10.0%` high, `25.0%` extreme) derive from a single `_category()` helper.
- **Input Feature Transparency**: When optional multi-day lag/rolling fields (`rainfallLag1d`, `rainfall3d`, `riverDischargeLag1d`, etc.) are supplied, `inputQuality` is `"complete"` (`approximatedFeatures: []`); when omitted, approximated features are enumerated explicitly in `approximatedFeatures` (`inputQuality: "approximated"`).

### 3.3 Off-Season Out-of-Distribution (OOD) Note

Historical Assam flood events in the ASDMA archive occur predominantly during the pre-monsoon and monsoon window (**May–October**, months `5–10`). Rather than silently overriding off-season requests to `month=7` (July), `/api/predict` preserves the true observation month and `monsoon_phase` encoding, and appends `"warnings": ["off-season input"]` whenever `month` falls outside May–October (`11–4`) so downstream operators and UI consumers know the input lies outside the primary monsoon flood regime.

---

## 4. Security, CSP & Authentication Architecture

### 4.1 JWT Claims, Single-Use Resets & Rate Limiting

- **Secret Enforcement**: Outside `ENVIRONMENT=development`, startup refuses default or `< 32`-character `SECRET_KEY` values.
- **Strict Token `typ` Separation**: Access tokens carry `"typ": "access"` and password-reset tokens carry `"typ": "password_reset"`. `get_current_user` rejects reset tokens (`HTTP 401`), and `/api/auth/reset-password` rejects access tokens (`HTTP 400`).
- **Single-Use Reset & Session Invalidation**: Every token embeds a sub-second monotonic `iat` claim. Completing a password reset updates `users.password_changed_at`, immediately invalidating both the consumed reset token and any pre-reset access tokens.
- **Isolated Rate Limiting**: `backend/rate_limit.py` enforces separate sliding-window buckets per endpoint (`login` keyed by `(ip, username)` plus a higher per-IP ceiling, `register`, `forgot_password`, `reset_password`, `predict`, `predict_live`), honours `X-Forwarded-For` exclusively from configured `TRUSTED_PROXIES`, and returns `HTTP 429` with `Retry-After`.

### 4.2 Dual-Mode Session Architecture: Bearer `localStorage` vs. Opt-In `HttpOnly` Cookie + Double-Submit CSRF (`R2`)

FloodPred supports two explicitly selectable session transport modes controlled by `AUTH_COOKIE_MODE` (`backend/config.py`) on the backend and `VITE_AUTH_COOKIE_MODE` on the frontend:

1. **Default Bearer Mode (`AUTH_COOKIE_MODE=false` / `VITE_AUTH_COOKIE_MODE=false`)**:
   - **Mechanism**: `/api/auth/login` and `/api/auth/register` return `{ user, token }` in JSON without emitting session cookies. The SPA stores the session under `localStorage["floodpred_auth"]` (with automatic one-time migration from `floodguard_auth`) and attaches `Authorization: Bearer <token>` on API calls.
   - **Threat Model & Trade-Off**: Works out-of-the-box across split-origin deployments (e.g., separate static CDN + API origin) with zero ambient cookie attachment and zero cross-site request forgery (CSRF) surface, at the trade-off that any same-origin JavaScript execution (XSS) could read the JWT from `localStorage`.

2. **Opt-In `HttpOnly` Cookie + Double-Submit CSRF Mode (`AUTH_COOKIE_MODE=true` / `VITE_AUTH_COOKIE_MODE=true`)**:
   - **Cookie Issuance**: `/api/auth/login` and `/api/auth/register` continue returning the unchanged JSON response body for API compatibility while also setting two cookies (`Path=/`, `SameSite=Lax`, `Secure=true` whenever `ENVIRONMENT != "development"`):
     - `floodpred_session`: `HttpOnly` cookie holding the signed `typ="access"` JWT (inaccessible to `document.cookie`, preventing XSS token exfiltration).
     - `floodpred_csrf`: JavaScript-readable cookie (`HttpOnly=false`) holding 32 bytes of `secrets.token_urlsafe(32)` entropy.
   - **Frontend Behaviour**: When `VITE_AUTH_COOKIE_MODE=true`, Axios enables `withCredentials: true`, omits the JWT from `localStorage` (persisting only non-secret user profile fields), reads `floodpred_csrf` from `document.cookie` to attach `X-CSRF-Token` on `POST`/`PUT`/`PATCH`/`DELETE`, and calls `POST /api/auth/logout` on sign-out.
   - **Double-Submit CSRF Enforcement & Bearer Precedence**:
     - `get_current_user` resolves credentials with **Bearer precedence**: if `Authorization: Bearer <token>` is present (`request.state.auth_source = "bearer"`), Bearer authentication wins over any cookie and is 100% exempt from CSRF checks so CLI/SDK/API integrations continue seamlessly.
     - When authenticated via `floodpred_session` (`request.state.auth_source = "cookie"`), all token checks (`exp`, `typ == "access"`, `password_changed_at`) run identically (`HTTP 401` on failure), and state-changing methods (`POST`, `PUT`, `PATCH`, `DELETE`) additionally verify `X-CSRF-Token` against `floodpred_csrf` using `secrets.compare_digest` (`HTTP 403` on missing or mismatched tokens).
   - **Logout & Explicit CORS Guard**: `POST /api/auth/logout` clears both `floodpred_session` and `floodpred_csrf` (`Max-Age=0`) in either mode. Startup validation in both `Settings` and `validate_cors_origins` refuses wildcard (`*`) or empty `CORS_ORIGINS` with `ValueError` whenever `AUTH_COOKIE_MODE=true`.

3. **Defense-in-Depth Mitigations Across Both Modes**:
   - **Strict Tier `(i)` CSP**: Enforces `default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; style-src-elem 'self' https://fonts.googleapis.com; style-src-attr 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`, blocking inline `<script>` and `<style>` injection (`'unsafe-inline'` is completely absent in production across both scripts and styles) and `eval()` while permitting required stylesheet, font, OpenStreetMap/CARTO/ArcGIS map tile, and Open-Meteo/API `connect-src` origins.
   - **Input Sanitization & Escaping**: Usernames are restricted to `^[A-Za-z0-9_.-]{3,50}$`, emails are validated via `EmailStr` (`<= 120` chars), React escapes rendered text nodes by default, and transactional emails HTML-escape all user values while redacting reset tokens from server logs.

### 4.3 Multi-Worker Rate Limiting: Atomic Redis Lua Sliding Window & Graceful Degradation (`R4`)

`backend/rate_limit.py` supports two `RateLimiterBackend` implementations selected via `RATE_LIMIT_BACKEND` (`memory` | `redis`) and `REDIS_URL` (`redis://localhost:6379/0` in `docker-compose.yml`):

1. **Single-Worker Development (`RATE_LIMIT_BACKEND=memory`, default)**:
   - Uses `InMemoryRateLimiter` storing sliding-window timestamps in process memory. Under multi-worker deployments (`uvicorn --workers N`), isolated per-process heaps allow up to $N \times \text{max\_attempts}$ requests before all workers saturate (verified in `docs/verification/r4_multiworker_proof.txt`).

2. **Multi-Worker Production (`RATE_LIMIT_BACKEND=redis`)**:
   - Uses `RedisRateLimiter`, which executes an atomic sorted-set (`ZSET`) sliding-window Lua script via `EVAL`. Because Redis executes `EVAL` scripts atomically (`ZREMRANGEBYSCORE` -> `ZCARD` -> `ZRANGE WITHSCORES` / `ZADD` -> `PEXPIRE`), concurrent OS worker processes cannot race under burst traffic, enforcing the exact global ceiling (e.g., `6` failed logins per `(ip, username)` per `60s`) with deterministic `Retry-After` headers and injectable clock support for unit tests.
   - **Bounded Latency (`<= 100 ms`)**: `create_redis_client` configures `socket_timeout=0.08`, `socket_connect_timeout=0.08`, and `Retry(NoBackoff(), 0)` paired with a `2.0s` local probe cooldown when degraded so a Redis network partition never stalls authentication or prediction endpoints.

3. **Failure-Mode Architecture: Automatic Fallback-to-Memory vs. Fail-Open / Fail-Closed**:
   - **Why Never Fail-Open**: Failing open (allowing unlimited requests when Redis is down) would completely disable brute-force login protection during a cache outage.
   - **Why Not Hard Fail-Closed (`HTTP 503`)**: Rejecting every login and flood prediction request during a transient Redis restart would block emergency responders during an active flood event.
   - **Chosen Strategy — Fail-Back to Per-Worker `InMemoryRateLimiter` + Explicit Health Degradation**: If `RATE_LIMIT_BACKEND=redis` cannot reach Redis at startup (`ping()`) or during any runtime `check()` call, `backend/rate_limit.py` logs `logger.error(...)` (with credentials redacted), switches seamlessly to its internal `InMemoryRateLimiter` (bounding brute-force traffic per worker rather than failing open), and sets `rateLimiterBackend="memory"`, `rateLimiterDegraded=true`, and overall `status="degraded"` on `GET /api/health` for operator alerting. Once the probe cooldown elapses and Redis responds again, `RedisRateLimiter` heals automatically (`rateLimiterBackend="redis"`, `rateLimiterDegraded=false`).

### 4.4 Build-Time Content-Security-Policy (CSP) Origins, Empirical `style-src` Tightening & HTTP Security Headers (`R1` / `S1`)

Rather than hardcoding development `localhost` / HMR WebSocket origins into static `index.html`, CSP is generated deterministically at dev/build time via Vite's `transformIndexHtml` hook (`vite.config.js::buildCspPolicy`) and mirrored on backend responses via `backend/security_headers.py::SecurityHeadersMiddleware` and `docs/deploy/nginx.conf.example`.

#### Empirical `style-src` Violation Attribution & Tightening (`S1`)

Prior to `S1`, production CSP included `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com` based on an unmeasured assumption that multiple UI libraries injected inline styles. Because W3C CSP Level 3 **never** blocks JavaScript CSSOM property assignments (`element.style.width = ...`, React `style={{...}}`, or WAAPI/CSSOM animation frames) — blocking only `<style>` / `<link rel="stylesheet">` elements (`style-src-elem`) and HTML `style="..."` string attributes / `setAttribute('style', ...)` (`style-src-attr`) — a headless Playwright Chromium sweep was executed across all 12 core routes plus `/district/dhemaji` and `/alerts` (including interactive map layers/markers/tooltips/drawers, Recharts & ApexCharts hover tooltips, native selects/tabs/toggles, toasts, and live `jspdf` / `exceljs` exports) with `'unsafe-inline'` removed (`docs/verification/csp/style-violations.json`):

| Source | Directive (`style-src-elem` vs `style-src-attr`) | Feature Affected | Pre-Fix Violations | Fixable? | Resolution |
| --- | --- | --- | --- | --- | --- |
| **`apexcharts` (`6.7.0`)** (`st.render` -> `doc.head.appendChild(css)`) | `style-src-elem` (`blockedURI: "inline"`, `@keyframes opaque ...`) | `/live-monitoring` `LiveCharts.jsx` core chart stylesheet (`#apexcharts-css`) | **1** | **Yes** | Configured `chart: { injectStyleSheet: false }` and imported static `apexcharts/dist/apexcharts.css` inside lazy `LiveCharts.jsx`. |
| **`apexcharts` (`6.7.0`)** (`Br.appendToForeignObject` -> `appendChild(legendStyles)`) | `style-src-elem` (`blockedURI: "inline"`, `.apexcharts-flip-y ...`) | `/live-monitoring` `LiveCharts.jsx` SVG `<foreignObject>` legend styles across 6 charts & range toggles | **12** | **Yes** | Suppressed via `chart: { injectStyleSheet: false }` and imported static `apexcharts/dist/apexcharts-legend.css` inside lazy `LiveCharts.jsx`. |
| **`index.html:13`** (`<link href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">`) | `style-src-elem` *(when external unpkg origin omitted)* | Duplicate CDN Leaflet stylesheet on every route | **13** *(only under `'self'`-only pass)* | **Yes** | Removed redundant CDN `<link>` from `index.html` (`MapContainer.jsx`, `LiveMap.jsx`, and `AssamMap.jsx` already bundle `leaflet/dist/leaflet.css` locally under `'self'`). |
| **`index.html:12`** (`<link href="https://fonts.googleapis.com/css2?family=Inter...">`) | `style-src-elem` *(external stylesheet)* | Inter webfont stylesheet | **0** *(with `https://fonts.googleapis.com`)* | Kept by design | Retained explicit `https://fonts.googleapis.com` origin in `style-src` / `style-src-elem`. |
| **FloodPred app code (`src/**`)** | Neither (`0` `elem`, `0` `attr`) | All 20 lazy pages & components | **0** | N/A | Uses Tailwind CSS classes in `src/index.css` and React `style={{...}}` CSSOM assignments; zero `style="..."` HTML strings, `innerHTML`, `L.divIcon`, or `setAttribute('style', ...)`. |
| **`framer-motion` (`11.5.4`)** | Neither (`0` `elem`, `0` `attr`) | Page transitions, drawers, modals, progress bars, toasts | **0** | N/A | Updates `transform`/`opacity` via CSSOM (`element.style`); `PopChild` `<style>` injection only runs in unused `mode="popLayout"`. |
| **`recharts` (`2.15.4`)** | Neither (`0` `elem`, `0` `attr`) | Dashboard, Historical, District & River SVG charts + hover `<Tooltip>` | **0** | N/A | Positions `<ResponsiveContainer>` and `<Tooltip>` via React `style={{...}}` (CSSOM). |
| **`leaflet` (`1.9.4`) & `react-leaflet` (`4.2.1`)** | Neither (`0` `elem`, `0` `attr`) | GIS tile panes, `CircleMarker`, `GeoJSON`, interactive tooltips | **0** | N/A | Positions tiles, markers, and tooltips via CSSOM (`el.style.transform`); `leaflet.markercluster` & `leaflet-fullscreen` are unused. |
| **`@radix-ui/*`** | Neither (`0` `elem`, `0` `attr`) | Selects, tabs, modals, toggles, tooltips | **0** | N/A | Zero `@radix-ui/*` modules are imported in `src/` (native HTML + Tailwind + Framer Motion used instead). |
| **`jspdf` (`4.2.1` / `html2canvas`) & `exceljs` (`4.4.0`)** | Neither (`0` `elem`, `0` `attr`) | `downloadPdf` & `downloadExcel` report exports | **0** | N/A | `doc.save()` and `Blob` download links do not inject `<style>` elements or `style="..."` attributes. |

- **Before (`R1` production style policy)**:
  `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com`
- **After (`S1` production style policy — Target Tier `(i)` achieved: zero `'unsafe-inline'`, zero runtime `<style>` hashes/nonces, `style-src-attr 'none'`)**:
  `style-src 'self' https://fonts.googleapis.com; style-src-elem 'self' https://fonts.googleapis.com; style-src-attr 'none'` *(development mode alone adds `'unsafe-inline'` to `style-src` for Vite HMR `<style>` injection)*.

#### Complete Production CSP Directive Matrix

| Directive | Production Policy Value | Allowed Origin / Token Justification |
| --- | --- | --- |
| `default-src` | `'self'` | Default-deny fallback restricting all unenumerated resource classes to the SPA origin. |
| `script-src` | `'self'` *(dev adds `'unsafe-inline' 'unsafe-eval'` only for Vite React Fast Refresh)* | Permits only bundled ES module chunks from `/assets/*.js`. Blocks all injected `<script>` tags, inline event handlers (`onerror=`), and `eval()` in production. |
| `style-src` | `'self' https://fonts.googleapis.com` *(dev adds `'unsafe-inline'` only for Vite HMR)* | Fallback stylesheet policy with `'unsafe-inline'` completely removed in production (`S1` Tier `(i)`). Permits compiled Vite CSS bundles (`index-*.css`, lazy `leaflet-*.css`, lazy `apexcharts-*.css`) from `'self'` and Google Fonts Inter CSS (`index.html`). |
| `style-src-elem` | `'self' https://fonts.googleapis.com` | Explicitly locks `<style>` and `<link rel="stylesheet">` elements to `'self'` and `https://fonts.googleapis.com`, blocking all runtime `<style>` tag injection (`0` `<style>` tags in DOM across all routes). |
| `style-src-attr` | `'none'` | Blocks all inline HTML `style="..."` attributes and `el.setAttribute('style', ...)` / `innerHTML` style mutations while leaving CSSOM (`el.style.*` / React `style={{...}}`) unaffected. |
| `font-src` | `'self' https://fonts.gstatic.com data:` | `https://fonts.gstatic.com` serves Inter `.woff2` font files referenced by Google Fonts CSS; `data:` covers embedded SVG/CSS font glyphs. |
| `img-src` | `'self' data: blob: https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com https://*.tile.opentopomap.org https://server.arcgisonline.com https://unpkg.com` | Permits raster GIS map tiles rendered by Leaflet across `AssamMap.jsx` (`tile.openstreetmap.org`), `MapContainer.jsx` & `LiveMap.jsx` (`server.arcgisonline.com` Dark/Light Gray Canvas & `tile.opentopomap.org`), CARTO basemaps (`basemaps.cartocdn.com`), Leaflet marker PNGs (`unpkg.com`), and `data:`/`blob:` canvas/PDF exports. |
| `frame-src` | `'self' https://www.youtube.com https://www.youtube-nocookie.com` | Restricts `<iframe>` embeds in `src/components/monitoring/LiveCameraSection.jsx` (`cameraSources.js` `type: 'youtube'`) exclusively to self and YouTube live streams. |
| `media-src` | `'self' blob:` | Supports `<video>` / MSE `blob:` HLS playback in `LiveCameraSection.jsx` when river gauge CCTV streams are configured. |
| `worker-src` | `'self' blob:` | Supports same-origin and `blob:` web workers used by mapping/bundling runtimes. |
| `connect-src` | `'self' https://api.open-meteo.com https://flood-api.open-meteo.com https://geocoding-api.open-meteo.com https://nominatim.openstreetmap.org` + `VITE_CSP_CONNECT_SRC` | Permits XHR/`fetch` to same-origin `/api`, Open-Meteo Forecast (`weatherApi.js`), Open-Meteo Flood (`riverApi.js`), Open-Meteo Geocoding, and OSM Nominatim (`geocodingApi.js`). **`http://localhost:8000`, `http://127.0.0.1:8000`, and `ws://localhost:5173` are stripped automatically in `mode === 'production'`** unless explicitly supplied via space-separated `VITE_CSP_CONNECT_SRC`. |
| `object-src` | `'none'` | Blocks Flash/PDF/legacy `<object>` and `<embed>` plugin execution. |
| `base-uri` | `'self'` | Prevents `<base href="...">` injection attacks from hijacking relative asset/script URLs. |
| `form-action` | `'self'` | Restricts `<form>` submissions to same-origin endpoints. |
| `frame-ancestors` | `'none'` *(HTTP header only)* | Blocks clickjacking (`<iframe>` embedding of FloodPred by external sites). W3C CSP ignores `frame-ancestors`, `report-uri`, and `sandbox` inside `<meta http-equiv>`, so `frame-ancestors 'none'` is enforced at the HTTP response layer via `SecurityHeadersMiddleware` (`backend/security_headers.py`) and `docs/deploy/nginx.conf.example`, alongside `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=(self)`. |
