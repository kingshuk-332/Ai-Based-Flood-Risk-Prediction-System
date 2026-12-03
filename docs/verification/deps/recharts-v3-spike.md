# Recharts v2 -> v3 Migration Spike, Codebase Inventory & Pixel-Diff Report (`S3`)

- **Date Executed**: `2026-12-03`
- **Baseline Branch**: `swarm/s3-recharts` (`recharts@2.15.4` pinned)
- **Throwaway Spike Branch**: `spike/recharts-v3` (isolated scratch clone; **unmerged** — `recharts@3.11.3`)
- **Final Recommendation**: **NO-GO** (retain & pin exact `recharts@2.15.4`; review scheduled for `2027-06-03` or immediately upon any security advisory)

---

## 1. Complete Codebase Inventory & Recharts v3 Breaking-Changes Table

A full search across `src/` (`grep -rln "recharts" src/`) matched **9 files**: **7 JSX chart components/pages** importing runtime symbols from `recharts`, plus **2 comment-only references** (`src/pages/Dashboard.jsx` line 242 and `src/theme/ecoTheme.js` lines 2 & 27). Note also that `src/components/dashboard/ChartsSection.jsx` is a standalone legacy dashboard component not mounted on an active route in `src/App.jsx`, whereas the remaining 6 components render live across `/dashboard`, `/historical`, `/district/:id`, `/river-levels`, `/live-monitoring`, and `/flood-map` (`DistrictDrawer`).

| file | components & props used | applicable Recharts v3 breaking changes | estimated effort |
| --- | --- | --- | --- |
| `src/pages/HistoricalAnalysis.jsx` | `ResponsiveContainer` (`width="100%" height="100%"`), `BarChart` (`data`), `Bar` (`dataKey`, `fill="url(#...)"`, `radius={[6,6,0,0]}`), `AreaChart` (`data`), `Area` (`type="monotone"`, `dataKey`, `stroke`, `strokeWidth`, `fill`), `PieChart`, `Pie` (`data`, `dataKey`, `nameKey`, `innerRadius={55}`, `outerRadius={85}`, `paddingAngle={3}`), **`Cell` (`fill`)**, `XAxis` (`dataKey`, `stroke`, `fontSize`, `tickLine={false}`), `YAxis` (`stroke`, `fontSize`, `tickLine={false}`), `CartesianGrid` (`strokeDasharray`, `vertical={false}`, `stroke`, `opacity`), `Tooltip` (`content={<CustomTooltip />}` & `contentStyle={{...}}`) | **High impact**: (1) `<Cell>` is officially `@deprecated` in Recharts v3 (`types/component/Cell.d.ts`: *"This component is now deprecated and will be removed in Recharts 4.0. Please use the `shape` prop or `content` prop..."*) — requires refactoring `<Pie>` sector coloring onto per-datum `fill` / custom `shape`; (2) `BarChart` categorical band-scale padding & bar width rounding changed in v3, shifting bar X/width geometry by `1–2 px` across all bars (`25.31%` exact / `9.35%` `>2/255` chart-box pixel diff on `/historical`); (3) `CustomTooltip` receives Redux-backed `TooltipContentProps` where `payload` is read via context rather than injected chart state; (4) `LineChart`/`Line` are imported unused and tree-shaken. | **Medium (2.5–3 hrs)** — refactor `<Pie><Cell>` to `shape`/datum `fill`, re-baseline bar radius/band spacing & visual snapshots. |
| `src/components/analytics/ThresholdChart.jsx` | `ResponsiveContainer` (`width="100%" height="100%"`), `AreaChart` (`data`, `margin`), `Area` (`type="monotone"`, `dataKey`, `stroke`, `strokeWidth`, `fill`, `activeDot={{ r, fill, stroke, strokeWidth }}`), `XAxis` (`dataKey`, `stroke`, `fontSize`, `tickLine`, `axisLine`), `YAxis` (`domain`, `stroke`, `fontSize`, `tickLine`, `axisLine`, `tickFormatter`), `CartesianGrid`, **`ReferenceArea` (`y1`, `y2`, `fill`, `fillOpacity`)**, **`ReferenceLine` (`y`, `stroke`, `strokeDasharray`, `strokeWidth`, `label={{ value, fill, fontSize, position }}`)**, `Tooltip` (`content={<CustomThresholdTooltip ... />}`) | **Moderate impact**: (1) SVG layer ordering & `<ReferenceArea>`/`<ReferenceLine>` clipping changed in v3 (`y2={Math.ceil(maxVal) + 1}` out-of-domain clamping & baseline `3m` stroke clipping altered `57` chart pixels); (2) `<Tooltip>` SVG cursor vertical line height & coordinate snapping changed on hover (`132` chart pixels changed in `03c_threshold_tooltip_hover.png`); (3) `AccessibilityManager` wraps chart interaction with keyboard tab-focus region behavior. | **Medium (1.5–2 hrs)** — verify `ifOverflow="extendDomain"` / domain clamping on `ReferenceArea` & `ReferenceLine` labels and re-verify custom tooltip props. |
| `src/components/analytics/HydroCharts.jsx` | `ResponsiveContainer` (`width="100%" height="100%"` × 3), `AreaChart` (`data`, `margin={{ top: 5, right: 5, left: -25, bottom: 0 }}` × 3), `Area` (`type="monotone"`, `dataKey`, `stroke`, `strokeWidth`, `fill` × 3), `XAxis` (`dataKey`, `stroke`, `fontSize={10}`, `tickLine={false}` × 3), `YAxis` (`stroke`, `fontSize={10}`, `tickLine={false}`, `domain` × 3), `CartesianGrid` (× 3), `Tooltip` (`content={<CustomChartTooltip unit=... />}` × 3), `ReferenceLine` (imported, unused) | **Moderate impact**: Negative left margin (`left: -25`) interacts with Recharts v3's revised `YAxis` default width (`60px`) & SVG viewBox clipping, shifting curve anti-aliasing and axis boundary pixels (`238` pixels / `0.1119%` inside `.recharts-wrapper` on `01b_dashboard_hydrocharts.png`). Each of the 3 charts also instantiates an isolated Redux store in v3. | **Low–Medium (1.5 hrs)** — replace `margin={{ left: -25 }}` hack with explicit `YAxis width={36}` in v3 and verify 24h/7d/30d switcher states. |
| `src/components/dashboard/TopCards.jsx` | `ResponsiveContainer` (`width="100%" height="100%"` × 4), `AreaChart` (`data` × 4), `Area` (`type="monotone"`, `dataKey="v"`, `stroke`, `strokeWidth={2}`, `dot={false}`, `fill` × 4), `Tooltip` (`content={({ active, payload }) => ...}` × 4) | **Low–Moderate impact**: (1) Inline render-callback `Tooltip content={({ active, payload }) => ...}` now receives v3 `TooltipContentProps` (`payload` typed as `ReadonlyArray<TooltipPayloadEntry>`); (2) Default `AreaChart` `margin` (`5px`) + `d3-shape@3.2.1` monotone curve interpolation shifts `2,994` sub-pixel gradient/curve pixels (`7.17%` exact within `290x36` sparkline boxes) across the 4 KPI sparklines; (3) Instantiates 4 Redux stores on initial `/dashboard` load. | **Low (1 hr)** — verify sparkline hover tooltip positioning inside `overflow-hidden` `GlassCard` (`allowEscapeViewBox`). |
| `src/components/monitoring/RiverWaterLevel.jsx` | `ResponsiveContainer` (`width="100%" height="100%"` × 8), `AreaChart` (`data={st.history}` × 8), `Area` (`type="monotone"`, `dataKey="discharge"`, `stroke`, `strokeWidth={2}`, `fill` × 8) | **Low–Moderate impact**: (1) Recharts v3 removes the internal `<clipPath><rect>` per sparkline (`rectCount` per `<svg>` drops from `2` in v2 to `1` in v3 across all 8 station sparklines) and shifts monotone stroke pixels (`62` pixels across 8 `96x40` sparklines); (2) Mounts **8 separate Redux stores** simultaneously on `/river-levels` & `/live-monitoring`. | **Low (0.5–1 hr)** — verify `96x40` flex container sizing under `ResizeObserver` (`ResponsiveContainer`). |
| `src/components/map/DistrictDrawer.jsx` | `ResponsiveContainer` (`width="100%" height={40}` × 2), `AreaChart` (`data` × 2), `Area` (`type="monotone"`, `dataKey`, `stroke`, `strokeWidth={1.5}`, `fill`, `dot={false}` × 2) | **Low–Moderate impact**: Renders inside a Framer Motion slide-in drawer (`initial={{ x: '100%' }} animate={{ x: 0 }}`); Recharts v3 `ResponsiveContainer` `initialDimension={{ width: -1, height: -1 }}` + `ResizeObserver` timing during transform animations must be checked to prevent `-1px` initial SVG warnings. | **Low (0.5–1 hr)** — test drawer open/close resize observer behavior on mobile & desktop widths. |
| `src/components/dashboard/ChartsSection.jsx` | `ResponsiveContainer` (`width="100%" height={220}` × 4), `AreaChart`, `Area`, `LineChart`, `Line` (`dot={{ r: 3 }}`), `BarChart`, `Bar` (`radius={[6,6,0,0]}`), `XAxis` (`tick`, `axisLine={false}`, `tickLine={false}`), `YAxis`, `CartesianGrid`, `Tooltip` (`contentStyle={tooltipStyle}`) | **Low–Moderate impact**: Currently unmounted legacy component; `BarChart` band-scale geometry and default `Tooltip` `DefaultTooltipContent` wrapper styles changed in v3. | **Low (0.5 hr)** — visual QA if re-mounted or candidate for dead-code cleanup. |
| `src/pages/Dashboard.jsx` & `src/theme/ecoTheme.js` | *(Comment-only mentions — zero `recharts` imports)* | None directly (`Dashboard.jsx` mounts `TopCards` + `HydroCharts`; `ecoTheme.js` exports hex color constants). | **0 hrs** |

**Total Estimated Migration & Visual Re-baselining Effort**: **~7.5–9.5 engineering hours** (plus adding explicit `react-is@^18.3.1` direct dependency and updating S2 bundle-size budgets).

---

## 2. Throwaway `spike/recharts-v3` Build, Lint, Dependency & CSP Results

In an isolated clone (`wt-spike-v3`, branch `spike/recharts-v3`), `npm install recharts@latest` upgraded `recharts` from `2.15.4` to **`3.11.3`**:

### 2.1 Compile, Lint & Peer-Dependency Findings
- **`npx eslint . --max-warnings=0`**: Passed (`0` errors, `0` warnings — JSX runtime compiled cleanly without syntax errors because FloodPred uses untyped `.jsx` rather than `tsc`).
- **`peerDependencies` Regression**:
  - `recharts@2.15.4` requires only `react` and `react-dom` (`^16.0.0 || ^17.0.0 || ^18.0.0 || ^19.0.0`), shipping `react-is@18.3.1` in its own `dependencies`.
  - `recharts@3.11.3` promotes **`"react-is": "^16.8.0 || ^17.0.0 || ^18.0.0 || ^19.0.0"`** to a **mandatory `peerDependencies` entry** (`node_modules/recharts/package.json` line 96), which FloodPred's `package.json` does not currently declare directly.
- **Transitive Dependency Churn (`package-lock.json` diff)**:
  - **Added 11 packages**: `@reduxjs/toolkit@2.16.0`, `react-redux@9.3.1`, `redux@5.0.1`, `redux-thunk@3.1.0`, `reselect@5.2.0`, `immer@11.2.14`, `es-toolkit@1.53.2`, `use-sync-external-store@1.7.0`, `@types/use-sync-external-store@0.0.6`, `@standard-schema/spec@1.1.0`, `@standard-schema/utils@0.3.0`.
  - **Removed 6 packages**: `lodash@4.18.1`, `react-smooth@4.0.4`, `react-transition-group@4.4.5`, `dom-helpers@5.2.1`, `fast-equals@5.4.1`, `recharts-scale@0.4.5`.
  - **Bumped 15 packages**: `recharts` (`2.15.4 -> 3.11.3`), `victory-vendor` (`36.9.2 -> 38.1.1`), `eventemitter3` (`4.0.7 -> 5.0.4`), and 12 `d3-*` / `@types/d3-shape` patch versions.

### 2.2 Production Bundle Size Delta (`npx vite build`)

Measured identically across `dist/assets/` (raw bytes, Python `gzip -9` bytes, and Vite reported gzip kB):

| Metric / Chunk | `recharts@2.15.4` (Baseline) | `recharts@3.11.3` (Spike) | Exact Delta | % Change |
| --- | ---: | ---: | ---: | ---: |
| **`dist/assets/recharts-*.js` (raw)** | `421.23 kB` (`421,234 B`) | `492.90 kB` (`492,897 B`) | **`+71.67 kB` (`+71,663 B`)** | **`+17.01%`** |
| **`dist/assets/recharts-*.js` (gzip-9 / Vite gzip)** | `113.05 kB` (`113.72 kB` Vite) | `139.36 kB` (`140.01 kB` Vite) | **`+26.31 kB` (`+26.29 kB` Vite)** | **`+23.27%`** |
| `dist/assets/react-*.js` (raw / gzip-9) | `183.67 kB` / `60.34 kB` | `184.06 kB` / `60.63 kB` | `+0.39 kB` / `+0.29 kB` | `+0.21%` / `+0.48%` |
| `dist/assets/index-*.js` entry (raw / gzip-9) | `276.56 kB` / `90.50 kB` | `276.86 kB` / `90.61 kB` | `+0.30 kB` / `+0.11 kB` | `+0.11%` / `+0.12%` |
| **Total JS across `dist/assets/*.js` (raw)** | `3,890.95 kB` (`3,890,954 B`) | `3,963.72 kB` (`3,963,720 B`) | **`+72.77 kB` (`+72,766 B`)** | **`+1.87%`** |
| **Total JS across `dist/assets/*.js` (gzip-9)** | `1,159.81 kB` (`1,159,812 B`) | `1,186.51 kB` (`1,186,510 B`) | **`+26.70 kB` (`+26,698 B`)** | **`+2.30%`** |

> **Performance Budget Impact**: The **`+23.27%` (`+26.31 kB` gzip)** increase in the `recharts` chunk exceeds the project's **`+10%` vendor chunk gzip budget** (`S2c`) by more than **2.3x**, driven entirely by Redux Toolkit + React-Redux + Immer + Reselect + `es-toolkit` state management bundled into `recharts@3`.

### 2.3 CSP & Inline Style Verification (`python e2e/csp_smoke.py`)
- Executed the full 12-route live Chromium `e2e/csp_smoke.py` suite against `wt-spike-v3` (`recharts@3.11.3`):
  - **Result**: `0` CSP violations across all 12 routes (`/`, `/login`, `/dashboard`, `/flood-map`, `/live-monitoring`, `/weather`, `/river-levels`, `/historical`, `/reports`, `/settings`, `/predictions`, `/admin`), `0` page errors, and both negative CSP tests (`script-src-elem` inline script block + `connect-src` external fetch block) **PASSED**.
  - **DOM Style Inspection**: `recharts@3.11.3` did **not** inject any additional `<style>` elements (`styleElementCount` remained `1` across all views — identical to v2), while `.recharts-tooltip-wrapper` continues to apply positioning inline via CSSOM (`visibility: visible; pointer-events: none; position: absolute; top: 0px; left: 0px; transition: transform 400ms; transform: translate(676px, 127px);`).

---

## 3. Deterministic `1440x900` Playwright Screenshot Pixel-Diff Comparison

### Methodology
Both `recharts@2.15.4` and `recharts@3.11.3` production builds were rendered in headless Chromium at fixed **`1440x900`** (`deviceScaleFactor: 1`, `Asia/Kolkata`, `reduced_motion: "reduce"`) against a freshly seeded SQLite database with:
1. Frozen wall-clock `Date` (`2026-12-03T12:00:00Z`), deterministic Mulberry32 `Math.random`, disabled CSS animations/transitions, awaited `document.fonts.ready`, and suppressed `>=1s` polling intervals;
2. Deterministic Playwright route fixtures for Open-Meteo weather/flood discharge endpoints, `/api/metrics/top`, `/api/news`, and map tiles (verified via a back-to-back `v2` vs `v2-control` run producing `0.0000%` pixel diff on `/historical` and `/river-levels`).
3. Pixel comparison computed with Python `PIL` (`Pillow 13.0.0`) + `numpy 2.5.5` across all `1,296,000` viewport pixels (`1440 × 900`) and cropped `.recharts-wrapper` bounding boxes.

### Per-View Pixel-Diff Table (`recharts@2.15.4` vs `recharts@3.11.3`)

| View ID & Route | Rendered Recharts Components in Viewport | Full `1440x900` Exact Diff Pixels (`>0/255`) | Full `1440x900` Exact Diff `%` | Perceptual Diff `%` (`>8/255`) | Chart-Box (`.recharts-wrapper`) Diff `%` | Root Cause of Measured Visual / DOM Delta in v3 |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| **1. Dashboard KPIs** (`/dashboard`, `01_dashboard.png`) | `TopCards` — 4 `AreaChart` sparklines (`svg.recharts-surface`: 4 in viewport, 7 on page) | `3,301 / 1,296,000` | **`0.2547%`** | `0.0103%` | `7.1695%` (`2,994 / 41,760` px) | `d3-shape` `3.2.0 -> 3.2.1` monotone curve & linearGradient sub-pixel rasterization shift across the 4 `290×36` sparklines. |
| **1b. Dashboard HydroCharts** (`/dashboard#hydrological-analytics`, `01b_dashboard_hydrocharts.png`) | `HydroCharts` — 3 `AreaChart`s with `XAxis`, `YAxis`, `CartesianGrid`, `Tooltip` | `238 / 1,296,000` | **`0.0184%`** | `0.0059%` | `0.1119%` (`238 / 212,784` px) | 100% of changed pixels lie inside the 3 `.recharts-wrapper` boxes (`y = 466..553`): v3 `YAxis` width & negative left margin (`left: -25`) curve/clipping shift. |
| **2. Historical Analytics** (`/historical`, `02_historical.png`) | `HistoricalAnalysis` — 2 `BarChart`s, 1 `AreaChart`, 1 `PieChart` (`<Cell>`) | `223,048 / 1,296,000` | **`17.2105%`** (`4.4394%` `>2/255`) | **`0.5397%`** (`6,994` px) | **`25.3106%`** (`9.3533%` `>2/255`) | **Major visual shift**: v3 `BarChart` band-scale spacing shifts bar X/width edges by `1–2 px` on every bar (`Mar`–`Oct` & 7 districts), alters `AreaChart` `2021` left axis edge, alters `PieChart` `<Cell>` sector edges, and alters `whileInView` card timing under Redux mount. |
| **3. Analytics ThresholdChart** (`/district/kamrup-metro`, `03_district_threshold.png` + `03c` hover) | `ThresholdChart` — `AreaChart` + `ReferenceArea` + 2 `ReferenceLine`s + `Tooltip` hover | `98 / 1,296,000` (resting)<br>`173 / 1,296,000` (hover) | **`0.0076%`** (resting)<br>**`0.0133%`** (hover) | `0.0061%` (resting)<br>`0.0077%` (hover) | `0.0168%` (resting)<br>`0.0390%` (hover) | Left `3m` baseline clipping (`x = 140..172`) & `ReferenceLine`/`ReferenceArea` layer order shift; on hover (`03c`), v3 renders a different `<Tooltip>` vertical cursor line height at `Now`. |
| **4. River Levels** (`/river-levels`, `04_river_levels.png`) | `RiverWaterLevel` — 8 `AreaChart` station discharge sparklines | `62 / 1,296,000` | **`0.0048%`** | `0.0013%` | `0.2691%` (`62 / 23,040` px) | 100% of changed pixels lie inside the 8 `96×40` sparklines; v3 removes internal `<clipPath><rect>` (`rectCount` per `<svg>`: `2 -> 1`) and shifts top stroke anti-aliasing. |

---

## 4. Evidence-Backed GO / NO-GO Recommendation

### Verdict: **NO-GO** — Retain & Pin `recharts@2.15.4` on `fix/audit-followup-2`

1. **Zero Security Benefit Today**: Empirical verification on `2026-12-03` ([`recharts-v2-verification.txt`](recharts-v2-verification.txt), [`recharts-transitive-audit.json`](recharts-transitive-audit.json)) confirms **`0` `npm audit` security advisories** across `recharts@2.15.4` and all **39 unique transitive dependencies** (`40` lockfile instances), and full React `18.3.1` peer compatibility. The npm deprecation message on `2.15.4` is strictly a maintainer feature/bugfix EOL notice for the `2.x` line, not a vulnerability disclosure.
2. **Significant Bundle Bloat (`+23.27%` gzip)**: Upgrading to `recharts@3.11.3` inflates `dist/assets/recharts-*.js` by **`+71.67 kB` raw (`421.23 kB -> 492.90 kB`) and `+26.31 kB` gzip (`113.05 kB -> 139.36 kB`)** by pulling in `@reduxjs/toolkit`, `react-redux`, `redux`, `immer`, `reselect`, and `es-toolkit`, breaching our `+10%` lazy vendor chunk budget.
3. **Visual & API Regressions**: `/historical` exhibits **`17.21%` exact (`0.54%` perceptual `>8/255`, `9.35%` `>2/255` inside chart boxes)** pixel divergence across `BarChart`, `AreaChart`, and `PieChart`, `<Cell>` is deprecated for removal, `react-is` becomes an undeclared peer dependency, and 7 files (`~7.5–9.5 hrs`) require migration & visual re-baselining.
4. **Lifecycle Guard Rails Adopted**:
   - Exact version `"recharts": "2.15.4"` pinned in `package.json` & `package-lock.json`.
   - `.github/dependabot.yml` allows npm security patches while ignoring `recharts >= 3.0.0` major bumps.
   - `.github/workflows/security-audit.yml` runs monthly (`0 6 1 * *`) + `workflow_dispatch` production `npm audit` and allow-list checks.
   - Lifecycle review scheduled for **`2027-06-03`** in `docs/SECURITY.md` (or immediately if any future CVE/GHSA affects `recharts@2.15.4` or its transitive tree).
