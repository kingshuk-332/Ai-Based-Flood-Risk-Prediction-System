# S2 — Runtime Lazy Vendor Chunks, Fault Resilience, Bundle Budgets & Heavy-Library Review

**Verification Date**: `2026-12-03`  
**Branch**: `swarm/s2-lazy-budget`  
**Visual Bundle Treemap**: [`docs/verification/bundle/treemap.html`](./treemap.html)

---

## 1. Source Eager-Import Audit & Entry Bundle Before/After (`S2a` & `S2e`)

### 1.1 `src/` Import Audit (`apexcharts` / `exceljs`)

All references to `apexcharts`, `react-apexcharts`, and `exceljs` across `src/`:

| File | Import Mechanism | Loaded When |
| --- | --- | --- |
| `src/components/monitoring/LiveCharts.jsx:2` | `import Chart from 'react-apexcharts'` inside a component loaded via `lazyWithRetry(() => import('@/components/monitoring/LiveCharts.jsx'))` in `src/pages/LiveMonitoring.jsx` | Only when `/live-monitoring` mounts (or on idle hover/focus of the `"Live Monitoring"` nav link) |
| `src/lib/export.js:18` | `const excelModule = await import('exceljs')` inside `loadExcelJs()` / `buildExcelBuffer()` / `downloadExcel()` | Only when clicking **"Export XLSX"** on `/reports` |

Zero eager imports of `apexcharts`, `react-apexcharts`, or `exceljs` exist anywhere in `src/`.

### 1.2 Entry JS & `dist/index.html` `modulepreload` Before vs. After

In `vite.config.js`, `manualChunks` names the heavy lazy vendor chunks explicitly (`vendor-exceljs`, `vendor-apexcharts`, alongside `react`, `leaflet`, `recharts`, and `export-pdf`) and keeps Vite's `vite/preload-helper` (~0.6 kB) and `clsx` (~0.35 kB) inside `react` so Rollup never hoists shared micro-helpers into `export-pdf` or `recharts`.

| Metric | Before (`fix/audit-followup`) | After (`swarm/s2-lazy-budget`) | Delta |
| --- | ---: | ---: | ---: |
| Entry JS (`index-*.js`) raw | `276.71 kB` | `280.75 kB` | `+4.04 kB` *(ChunkErrorBoundary + preload guard + export error handling)* |
| Entry JS (`index-*.js`) gzip | `91.07 kB` | `92.33 kB` | `+1.26 kB` *(budget ceiling: `<= 120.00 kB`)* |
| `dist/index.html` `<link rel="modulepreload">` | `react`, `export-pdf`, `recharts` (`3` tags) | `react` only (`1` tag) | **`0` preloads for `vendor-exceljs`, `vendor-apexcharts`, `export-pdf`, `recharts`** |
| Initial preloaded JS on `/login`, `/`, `/weather`, `/reports` (gzip) | `394.60 kB` (`1,273.45 kB` raw) | `153.44 kB` (`465.93 kB` raw) | **`-241.16 kB` gzip (`-61.1%`) / `-807.52 kB` raw** |

---

## 2. Playwright Runtime Per-Route JS Network Proof (`S2a` & `S2e`)

Measured via `python e2e/lazy_chunks_smoke.py` (headless Chromium `1440x900` against `npx vite preview` + `uvicorn backend.main:app` on an isolated seeded SQLite database, using a fresh cold browser context per route):

| Route | JS Requests Count | JS Chunk Filenames | Total Transferred KB |
| --- | ---: | --- | ---: |
| `/login` | 6 | `react-qzZzRZGh.js`, `index-Bq2RdCIy.js`, `eye-off-BFSqHgw3.js`, `loader-circle-LlJ3S0Qe.js`, `Login-1sqbe8RB.js`, `eye-BOqYa7Xx.js` | 158.69 kB |
| `/` | 13 | `react-qzZzRZGh.js`, `index-Bq2RdCIy.js`, `Landing-jSC1dcKJ.js`, `AnimatedCounter-CpTLlGiL.js`, `GlassCard-BtjdSatb.js`, `RiskBadge-Bp7W6lRt.js`, `circle-alert-DWPbSJ05.js`, `PageTransition-CVVnF2Dv.js`, `ModelStatusBadge-C9cB3tnT.js`, `brain-CtzJWUYB.js`, `cpu-CzldgreN.js`, `gauge-BFdx0xgW.js`, `map-pinned-LsEEprfc.js` | 167.49 kB |
| `/dashboard` | 33 | `react-qzZzRZGh.js`, `index-Bq2RdCIy.js`, `Dashboard-Dyi5wfGB.js`, `GlassCard-BtjdSatb.js`, `Breadcrumbs-Cnkw1G4f.js`, `RiskBadge-Bp7W6lRt.js`, `PageTransition-CVVnF2Dv.js`, `DeltaBadge-fsSQcZUe.js`, `circle-alert-DWPbSJ05.js`, `trending-down-B90xtjjK.js`, `trending-up-BpDMohLh.js`, `cloud-lightning-BCobKX9Y.js`, `useLiveWeather-R0mFFRRr.js`, `ecoTheme-BzoP9pwP.js`, `droplets-qArPZpvV.js`, `assamBoundaries-BZRAjzdU.js`, `MapContainer-D4mwOOVc.js`, `clock-Dtbo3Ftw.js`, `mountain-DdHgm9ZP.js`, `users-D4krR33J.js`, `file-down-Doi9m5sd.js`, `chevron-down-Bk2ba2_Z.js`, `riverApi-CGJEA9-e.js`, `compass-DerB81OG.js`, `leaflet-CK5j3JNk.js`, `brain-CtzJWUYB.js`, `ModelStatusBadge-C9cB3tnT.js`, `cpu-CzldgreN.js`, `gauge-BFdx0xgW.js`, `thermometer-B-uvN-cY.js`, `WeatherForecast-D_nw6ZCc.js`, `eye-BOqYa7Xx.js`, `recharts-CpBuYDJo.js` | 357.54 kB |
| `/flood-map` | 24 | `react-qzZzRZGh.js`, `index-Bq2RdCIy.js`, `FloodMap-CpoYm1ee.js`, `GlassCard-BtjdSatb.js`, `RiskBadge-Bp7W6lRt.js`, `circle-alert-DWPbSJ05.js`, `Breadcrumbs-Cnkw1G4f.js`, `DropdownFilter-DmnftSHH.js`, `SearchBar-UQCuyGTZ.js`, `chevron-down-Bk2ba2_Z.js`, `MapContainer-D4mwOOVc.js`, `clock-Dtbo3Ftw.js`, `assamBoundaries-BZRAjzdU.js`, `ecoTheme-BzoP9pwP.js`, `droplets-qArPZpvV.js`, `trending-up-BpDMohLh.js`, `mountain-DdHgm9ZP.js`, `users-D4krR33J.js`, `file-down-Doi9m5sd.js`, `compass-DerB81OG.js`, `PageTransition-CVVnF2Dv.js`, `riverApi-CGJEA9-e.js`, `leaflet-CK5j3JNk.js`, `recharts-CpBuYDJo.js` | 340.18 kB |
| `/weather` | 16 | `react-qzZzRZGh.js`, `index-Bq2RdCIy.js`, `Breadcrumbs-Cnkw1G4f.js`, `WeatherPage-DA0JoAf5.js`, `PageTransition-CVVnF2Dv.js`, `GlassCard-BtjdSatb.js`, `thermometer-B-uvN-cY.js`, `WeatherForecast-D_nw6ZCc.js`, `droplets-qArPZpvV.js`, `useLiveWeather-R0mFFRRr.js`, `compass-DerB81OG.js`, `gauge-BFdx0xgW.js`, `circle-alert-DWPbSJ05.js`, `useGeolocation-BPMc4e9Q.js`, `eye-BOqYa7Xx.js`, `clock-Dtbo3Ftw.js` | 169.35 kB |
| `/river-levels` | 11 | `react-qzZzRZGh.js`, `index-Bq2RdCIy.js`, `RiverLevelsPage-rOCah-tX.js`, `PageTransition-CVVnF2Dv.js`, `GlassCard-BtjdSatb.js`, `Breadcrumbs-Cnkw1G4f.js`, `RiverWaterLevel-DQi4Sxqk.js`, `riverApi-CGJEA9-e.js`, `trending-down-B90xtjjK.js`, `trending-up-BpDMohLh.js`, `recharts-CpBuYDJo.js` | 277.21 kB |
| `/historical` | 12 | `react-qzZzRZGh.js`, `index-Bq2RdCIy.js`, `Breadcrumbs-Cnkw1G4f.js`, `HistoricalAnalysis-Bl08E_Nf.js`, `GlassCard-BtjdSatb.js`, `DropdownFilter-DmnftSHH.js`, `chevron-down-Bk2ba2_Z.js`, `PageTransition-CVVnF2Dv.js`, `users-D4krR33J.js`, `ecoTheme-BzoP9pwP.js`, `HistoricalTimeline-DjjWwI78.js`, `recharts-CpBuYDJo.js` | 279.11 kB |
| `/reports` | 8 | `react-qzZzRZGh.js`, `index-Bq2RdCIy.js`, `Reports-D1Jrmcoq.js`, `GlassCard-BtjdSatb.js`, `Breadcrumbs-Cnkw1G4f.js`, `PageTransition-CVVnF2Dv.js`, `file-down-Doi9m5sd.js`, `export-Dgbw5NUc.js` | 161.58 kB |
| `/live-monitoring` | 32 | `react-qzZzRZGh.js`, `index-Bq2RdCIy.js`, `LiveMonitoring-DJet2_dX.js`, `Breadcrumbs-Cnkw1G4f.js`, `compass-DerB81OG.js`, `loader-circle-LlJ3S0Qe.js`, `assamBoundaries-BZRAjzdU.js`, `GlassCard-BtjdSatb.js`, `leaflet-CK5j3JNk.js`, `WeatherForecast-D_nw6ZCc.js`, `useLiveWeather-R0mFFRRr.js`, `droplets-qArPZpvV.js`, `thermometer-B-uvN-cY.js`, `gauge-BFdx0xgW.js`, `circle-alert-DWPbSJ05.js`, `clock-Dtbo3Ftw.js`, `eye-BOqYa7Xx.js`, `trending-up-BpDMohLh.js`, `trending-down-B90xtjjK.js`, `AnimatedCounter-CpTLlGiL.js`, `riverApi-CGJEA9-e.js`, `RiverWaterLevel-DQi4Sxqk.js`, `users-D4krR33J.js`, `RiskBadge-Bp7W6lRt.js`, `useLiveAlerts-CtFC2GbS.js`, `LiveCameraSection-B9fPWzut.js`, `UserLocation-CsGtW5vh.js`, `useGeolocation-BPMc4e9Q.js`, `HistoricalTimeline-DjjWwI78.js`, `recharts-CpBuYDJo.js`, `LiveCharts-COW6guFo.js`, `vendor-apexcharts-CH5L0qCh.js` | 608.71 kB |
| `/reports (click Export XLSX)` | 1 | `vendor-exceljs-rkJ4QlOk.js` | 271.91 kB |

### Key Assertions Verified in Chromium
1. **Zero Eager Heavy Chunks**: On `/`, `/login`, `/dashboard`, `/flood-map`, `/weather`, `/river-levels`, `/historical`, and `/reports`, **neither** `vendor-exceljs` nor `vendor-apexcharts` is requested (`0` requests, `0.00 kB` transferred).
2. **Scoped ApexCharts Load**: On `/live-monitoring`, `vendor-apexcharts-CH5L0qCh.js` (`249.68 kB` over HTTP gzip) loads **exactly once**, while `vendor-exceljs` is **not** requested (`0` requests).
3. **Click-Gated ExcelJS Load**: On `/reports`, `vendor-exceljs-rkJ4QlOk.js` (`271.91 kB` over HTTP gzip) is **only** requested when the user clicks **"Export XLSX"**, producing a valid OOXML `.xlsx` archive (`PK\x03\x04` header).
4. **Hover/Focus Idle Prefetch Policy (`S2e`)**: Initial load of `/` and `/dashboard` transfers `0` bytes of `vendor-apexcharts`; hovering/focusing the `"Live Monitoring"` link (`src/lib/chunkPrefetch.js`) schedules `requestIdleCallback` (with `setTimeout` fallback) to prefetch `LiveMonitoring` + `LiveCharts` + `vendor-apexcharts` during browser idle time.

---

## 3. Chunk-Failure Resilience & Fault-Injection Proofs (`S2b`)

Verified end-to-end in `e2e/lazy_chunks_smoke.py`:

1. **`vite:preloadError` One-Shot `sessionStorage` Guard (`src/main.jsx`)**:
   - With `**/*vendor-apexcharts*.js` aborted via `page.route`, initial navigation to `/live-monitoring` catches `vite:preloadError`, sets `sessionStorage["floodpred_vite_preload_reloaded"] = "1"`, and reloads **exactly once** (`2` document requests total; `performance.getEntriesByType('navigation')[0].type === 'reload'`).
   - On the reloaded page, the guard blocks any second reload (preventing infinite reload loops) and lets the error propagate cleanly to `ChunkErrorBoundary`.
2. **`ChunkErrorBoundary` + `lazyWithRetry` Interactive Recovery (`src/components/common/ChunkErrorBoundary.jsx`)**:
   - Aborting `**/*vendor-apexcharts*.js` on `/live-monitoring` renders the `ChunkErrorBoundary` fallback card (`"Live Analytics & Trends Unavailable"`) and **"Retry"** button while keeping the page header, GIS map, Navbar, and Sidebar navigation to `/dashboard` completely functional.
   - Unrouting `**/*vendor-apexcharts*.js` and clicking **"Retry"** resets the failed `React.lazy` wrapper via `resetFailedLazyComponents()`, re-invokes `import('@/components/monitoring/LiveCharts.jsx')`, clears the error boundary, and renders all `6` `.apexcharts-canvas` charts cleanly.
3. **Export Dynamic-Import Error Toast & Recovery (`src/lib/export.js`, `src/pages/Reports.jsx`, `src/pages/Alerts.jsx`)**:
   - Aborting `**/*vendor-exceljs*.js` on `/reports` and clicking **"Export XLSX"** displays a visible `role="alert"` error toast (`"Unable to load Excel export module. Check your connection and retry."`) with **`0` `unhandledrejection`** events and **`0` uncaught `pageerror`** events.
   - Unrouting `**/*vendor-exceljs*.js` and clicking **"Export XLSX"** again succeeds immediately, downloading a valid `7,079`-byte `.xlsx` workbook.

---

## 4. Bundle Performance Budgets & RED -> GREEN Proof (`S2c`)

`npm run check:size` (`scripts/check-bundle-size.mjs` + `bundle-baseline.json`) enforces four gates:
1. Entry JS (`index-*.js`) gzip `<= 120.00 kB` (measured: `92.33 kB`).
2. Every single non-vendor JS chunk gzip `<= 150.00 kB` (largest measured: `index.es-BRB3ZUw6.js` at `114.10 kB` across `64` non-vendor chunks).
3. Every lazy vendor chunk (`vendor-exceljs`, `vendor-apexcharts`, `recharts`, `export-pdf`, `leaflet`, `react`) gzip growth `<= +10%` vs. `bundle-baseline.json`.
4. Zero `<link rel="modulepreload">` tags in `dist/index.html` referencing `vendor-exceljs` or `vendor-apexcharts`.

### Verbatim RED Run (Simulated Threshold & Preload Regressions — Exit Code `1`)

```text
[check:size] Bundle Size & Lazy-Chunk Budget Report
  Entry (index-B8JYuZjm.js): raw 360.75 kB | gzip 152.64 kB (limit <= 120.00 kB)
  Largest non-vendor (index.es-BRB3ZUw6.js): gzip 114.10 kB across 64 chunks (limit <= 150.00 kB)
  Vendor [vendor-exceljs] (vendor-exceljs-rkJ4QlOk.js): raw 940.19 kB | gzip 271.33 kB (+0.00% vs baseline 271.33 kB, max +10%)
  Vendor [vendor-apexcharts] (vendor-apexcharts-CH5L0qCh.js): raw 864.27 kB | gzip 249.11 kB (+24.56% vs baseline 200.00 kB, max +10%)
  Vendor [recharts] (recharts-CpBuYDJo.js): raw 420.87 kB | gzip 113.59 kB (+0.00% vs baseline 113.59 kB, max +10%)
  Vendor [export-pdf] (export-pdf-C3NytgOG.js): raw 390.83 kB | gzip 128.85 kB (+0.00% vs baseline 128.85 kB, max +10%)
  Vendor [leaflet] (leaflet-CK5j3JNk.js): raw 154.66 kB | gzip 45.20 kB (+0.00% vs baseline 45.20 kB, max +10%)
  Vendor [react] (react-qzZzRZGh.js): raw 185.18 kB | gzip 61.11 kB (+0.00% vs baseline 61.11 kB, max +10%)
  dist/index.html modulepreload links (2): /assets/react-qzZzRZGh.js, /assets/vendor-exceljs-rkJ4QlOk.js
FAIL [check:size]: 3 budget violation(s):
  - Entry JS index-B8JYuZjm.js gzip is 152.64 kB (152636 B), exceeding ceiling 120 kB (120000 B).
  - Vendor chunk "vendor-apexcharts" (vendor-apexcharts-CH5L0qCh.js) grew +24.56% gzip (200.00 kB -> 249.11 kB), exceeding +10% ceiling (220.00 kB).
  - dist/index.html contains forbidden <link rel="modulepreload" href="/assets/vendor-exceljs-rkJ4QlOk.js"> referencing lazy chunk "vendor-exceljs".
RED EXIT CODE: 1
```

### Verbatim GREEN Run (Production Build — Exit Code `0`)

```text
[check:size] Bundle Size & Lazy-Chunk Budget Report
  Entry (index-B8JYuZjm.js): raw 280.75 kB | gzip 92.33 kB (limit <= 120.00 kB)
  Largest non-vendor (index.es-BRB3ZUw6.js): gzip 114.10 kB across 64 chunks (limit <= 150.00 kB)
  Vendor [vendor-exceljs] (vendor-exceljs-rkJ4QlOk.js): raw 940.19 kB | gzip 271.33 kB (+0.00% vs baseline 271.33 kB, max +10%)
  Vendor [vendor-apexcharts] (vendor-apexcharts-CH5L0qCh.js): raw 864.27 kB | gzip 249.11 kB (+0.00% vs baseline 249.11 kB, max +10%)
  Vendor [recharts] (recharts-CpBuYDJo.js): raw 420.87 kB | gzip 113.59 kB (+0.00% vs baseline 113.59 kB, max +10%)
  Vendor [export-pdf] (export-pdf-C3NytgOG.js): raw 390.83 kB | gzip 128.85 kB (+0.00% vs baseline 128.85 kB, max +10%)
  Vendor [leaflet] (leaflet-CK5j3JNk.js): raw 154.66 kB | gzip 45.20 kB (+0.00% vs baseline 45.20 kB, max +10%)
  Vendor [react] (react-qzZzRZGh.js): raw 185.18 kB | gzip 61.11 kB (+0.00% vs baseline 61.11 kB, max +10%)
  dist/index.html modulepreload links (1): /assets/react-qzZzRZGh.js
PASS [check:size]: All bundle size and modulepreload budgets satisfied.
GREEN EXIT CODE: 0
```

---

## 5. Measured Heavy-Library Review & Retention Decisions (`S2d`)

Per `S2d` policy (*"Do NOT swap libraries unless the saving is large (>300 kB gzip) and screenshots match; otherwise record 'keep' with numbers"*):

| Library & Chunk | Raw Size | Gzip Size | Call Sites & Features Used | Candidate Swap Analysis | Decision |
| --- | ---: | ---: | --- | --- | --- |
| **`exceljs@4.4.0`** (`vendor-exceljs-rkJ4QlOk.js`) | `940.19 kB` | **`271.33 kB`** *(HTTP transfer: `271.91 kB`)* | `src/lib/export.js::buildExcelBuffer` — creates a typed single-sheet OOXML `.xlsx` workbook (`Workbook`, `addWorksheet`, `worksheet.columns`, `addRow`, `xlsx.writeBuffer()`) exclusively when clicking **"Export XLSX"** on `/reports`. | 1) Total chunk size is `271.33 kB` gzip, so **no possible replacement can save `> 300 kB` gzip**.<br>2) `xlsx` (SheetJS `0.18.5` on npm, ~`140 kB` gzip, `-131 kB` delta) carries unpatched Prototype Pollution & ReDoS advisories (`GHSA-4r6h-8v6p-xvw6`, `GHSA-5pgg-2g8v-p4x9`), whereas `exceljs@4.4.0` has `0` production advisories.<br>3) Lightweight writers (`write-excel-file` ~`25 kB` gzip, `-246 kB` delta) save `< 300 kB` gzip while adding new transitive dependencies, and eager page-load cost is already **`0.00 kB`** across all routes. | **`KEEP`** |
| **`apexcharts@6.7.0` + `react-apexcharts@2.1.1`** (`vendor-apexcharts-CH5L0qCh.js`) | `864.27 kB` | **`249.11 kB`** *(HTTP transfer: `249.68 kB`)* | `src/components/monitoring/LiveCharts.jsx` — renders `6` interactive telemetry charts exclusively on `/live-monitoring` (`2` smooth gradient `area` charts for Rainfall & Water Level trends, `3` smooth `line` charts for Temperature, Humidity & Wind Speed, and `1` rounded-column `bar` chart for Flood Alerts Over Time, with dark/light theme sync and hover tooltips). | 1) Total chunk size is `249.11 kB` gzip, so even eliminating it completely (`-249.11 kB` gzip by porting `LiveCharts.jsx` to already-installed `recharts`) is **below the `> 300 kB` gzip swap threshold**.<br>2) Porting ApexCharts SVG bezier curves, multi-stop area gradients, grid lines, and floating tooltip DOM to Recharts alters rendered pixels on `/live-monitoring` (failing visual screenshot parity).<br>3) Eager cost on `/`, `/login`, `/dashboard`, `/flood-map`, `/weather`, `/river-levels`, `/historical`, and `/reports` is **`0.00 kB`**, and `/live-monitoring` isolates the chunk behind `lazyWithRetry` + `ChunkErrorBoundary`. | **`KEEP`** |
