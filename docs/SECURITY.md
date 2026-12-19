# Dependency Security & `npm audit` Triage Policy (`docs/SECURITY.md`)

This document records the dependency vulnerability triage, reachability analysis, remediation decisions, bundle size impact, and CI allow-list enforcement for the FloodPred Assam frontend (`package.json` / `package-lock.json`).

---

## 1. Before vs. After `npm audit` Summary

### Production Runtime Dependencies (`npm audit --omit=dev`)

| Metric | Before (`fix/audit-hardening`) | After (`fix/audit-followup`) | Delta |
| --- | ---: | ---: | ---: |
| **Critical** | 1 | **0** | -1 |
| **High** | 4 | **0** | -4 |
| **Moderate** | 2 | **0** | -2 |
| **Low** | 0 | **0** | 0 |
| **Info** | 0 | **0** | 0 |
| **Total** | **7** | **0** | **-7** |

### Full Dependency Tree Including `devDependencies` (`npm audit`)

| Metric | Before (`fix/audit-hardening`) | After (`fix/audit-followup`) | Delta |
| --- | ---: | ---: | ---: |
| **Critical** | 2 | **0** | -2 |
| **High** | 10 | **0** | -10 |
| **Moderate** | 5 | **0** | -5 |
| **Low** | 0 | **0** | 0 |
| **Info** | 0 | **0** | 0 |
| **Total** | **17** | **0** | **-17** |

---

## 2. Full Advisory Triage & Code Reachability Table

Every package flagged by `npm audit --omit=dev` (7 advisories) and `npm audit` (10 additional dev-only advisories), plus the transitive `uuid` advisory introduced by `exceljs@4.4.0` prior to override, was audited against `src/**`, `index.html`, and `vite.config.js`:

| package | severity | direct/transitive | reachable in our code? | fix available? | decision |
| --- | --- | --- | --- | --- | --- |
| `jspdf` (`2.5.2`, `<=4.2.0`) | critical | direct (prod) | **Partial (safe subset only)** — dynamically imported in `src/lib/export.js`, `src/pages/DistrictDetails.jsx`, and `src/components/map/DistrictDrawer.jsx` using only `new jsPDF()`, `.setFontSize()`, `.setFont()`, `.setTextColor()`, `.text()`, `.line()`, `.addPage()`, and `.save()`. Vulnerable `loadFile()` LFI, `html()`, `AcroForm`, `addJS()`, and BMP/GIF image decoders are **never** called. | Yes (`jspdf@4.2.1`) | **Upgraded** to `jspdf@^4.2.1`. Verified PDF helper compatibility, `eslint`, and `vite build`. |
| `dompurify` (`<=3.4.16`) | moderate | transitive (prod, via `jspdf`) | **No** — never imported in `src/**`; only pulled transitively for `jsPDF.html()`, which FloodPred never invokes. | Yes (via `jspdf@4.2.1` -> `dompurify@3.4.17+`) | **Upgraded transitively** via `jspdf@^4.2.1`. |
| `xlsx` (`0.18.5`, `*`) | high | direct (prod) | **Write-only** — dynamically imported solely in `src/lib/export.js::downloadExcel` (`json_to_sheet` + `writeFile`) to export district telemetry `.xlsx` files on `src/pages/Reports.jsx`. `XLSX.read` / `XLSX.readFile` are **never** called on untrusted uploads (mitigating GHSA-4r6h-8v6p-xvw6 & GHSA-5pgg-2g8v-p4x9). | No (SheetJS ceased publishing >=0.19.3 patches to public npm) | **Removed & replaced** with maintained `exceljs@^4.4.0` using dynamic `await import('exceljs')` in `src/lib/export.js`, verified via round-trip workbook test `e2e/verify_xlsx_export.mjs`. |
| `axios` (`1.18.1`, `1.0.0 - 1.19.0`) | high | direct (prod) | **Browser XHR adapter only** — used in `src/services/api.js` (`axios.create`) for JSON REST requests. Node HTTP/HTTP2/proxy/`fromDataURI` advisories do not execute in browser bundles, though prototype-pollution/header gadgets justified immediate patching. | Yes (`axios@1.22.0`) | **Upgraded** to `axios@^1.22.0` via `npm audit fix` and `package.json` range bump. |
| `follow-redirects` (`1.16.0 - 1.16.1`) | high | transitive (prod, via `axios`) | **No** — Node-only redirect helper under `axios`'s Node HTTP adapter; tree-shaken out of browser Vite bundles. | Yes (`1.16.2+` via `npm audit fix`) | **Upgraded** via `npm audit fix`. |
| `react-router` (`6.30.4`, `6.0.0 - 7.18.2`) | high | transitive (prod, via `react-router-dom`) | **Partial (SPA client routing only)** — `BrowserRouter`, `Routes`, `Route`, `Link`, `Navigate`, `useNavigate`, `useParams`, `useLocation` are active in `src/main.jsx`, `src/App.jsx`, and layout/pages. SSR hydration (`deserializeErrors`) and server `redirect()` are unused, while `matchPath`/`Link` are reachable. | Yes (`react-router-dom@7.18.7` / `react-router@7.18.7`) | **Upgraded** `react-router-dom` to `^7.18.7` (backwards-compatible `<BrowserRouter><Routes>` API), resolving all 4 `react-router` advisories; verified across all 12 app routes in Playwright Chromium. |
| `react-router-dom` (`6.30.4`, `<=7.17.0`) | moderate | direct (prod) | **Partial (SPA `<Link>` / `useNavigate`)** — all `<Link to=...>` and `navigate(...)` targets in `src/**` use internal relative paths (`/dashboard`, `/district/${d.id}`, `/login`), never user-supplied external URLs. | Yes (`react-router-dom@7.18.7`) | **Upgraded** to `react-router-dom@^7.18.7`. |
| `uuid` (`8.3.2`, `<11.1.1`) | moderate | transitive (prod, via `exceljs`) | **No** — `exceljs` invokes `uuidv4()` with zero arguments to tag worksheet `x14Id` GUIDs; `v3`/`v5`/`v6` with a caller-supplied `buf` (GHSA-w5hq-g745-h8pq) is never called. | Yes (`uuid@11.1.1+` dual CJS/ESM) | **Patched via `overrides`** (`"uuid": "^11.1.1"` in `package.json`); verified in both Node (`e2e/verify_xlsx_export.mjs`) and browser Vite bundle. |
| `cross-spawn` (`7.0.6`, `7.0.0 - 7.0.6`) | critical | transitive (dev, via `eslint`) | **No (dev CLI only)** — used by ESLint in developer/CI environments; never shipped in `dist/`. | Yes (`7.0.7+` via `npm audit fix`) | **Upgraded** via `npm audit fix`. |
| `vite` (`5.4.21`, `<=6.4.3`) | high | direct (dev) | **No in production (dev server only)** — advisories affect Vite dev server (`launch-editor`, `server.fs.deny`, `.map` optimized deps); production serves static `dist/` assets. | Yes (`vite@6.4.6`) | **Upgraded** to `vite@^6.4.6` in `devDependencies`. |
| `esbuild` (`0.21.5`, `<=0.24.2`) | moderate | transitive (dev, via `vite`) | **No in production (dev server only)** — GHSA-67mh-4wv8-2f99 affects `esbuild` dev server CORS; never shipped in `dist/`. | Yes (`esbuild@0.25.12` via `vite@6.4.6`) | **Upgraded transitively** via `vite@^6.4.6`. |
| `brace-expansion` (`<=1.1.20`) | high | transitive (dev, via `eslint-plugin-react` -> `minimatch`) | **No (dev lint globbing only)** — never shipped in `dist/`. | Yes (`npm audit fix`) | **Upgraded** via `npm audit fix`. |
| `js-yaml` (`4.3.0`, `4.0.0 - 4.3.1`) | high | transitive (dev, via `@eslint/eslintrc`) | **No (dev lint config parser only)** — never shipped in `dist/`. | Yes (`npm audit fix`) | **Upgraded** via `npm audit fix`. |
| `nanoid` (`3.3.16`, `<3.3.18`) | high | transitive (dev, via `postcss`) | **No (CSS build-time AST IDs only)** — never shipped in `dist/`. | Yes (`npm audit fix`) | **Upgraded** via `npm audit fix`. |
| `postcss` (`8.5.22`, `<=8.5.22`) | moderate | direct (dev) | **No (build-time trusted CSS only)** — compiles `src/index.css` + Tailwind at build time; never processes untrusted CSS. | Yes (`npm audit fix`) | **Upgraded** via `npm audit fix`. |
| `postcss-selector-parser` (`<6.1.5`) | moderate | transitive (dev, via `tailwindcss`) | **No (build-time CSS selector parser only)** — never shipped in `dist/`. | Yes (`npm audit fix`) | **Upgraded** via `npm audit fix`. |
| `source-map-js` (`1.0.0 - 1.2.1`) | high | transitive (dev, via `postcss`) | **No (build-time source-map parser only)** — never shipped in `dist/`. | Yes (`npm audit fix`) | **Upgraded** via `npm audit fix`. |
| `zod` (`4.4.3`, `<4.6.6`) | high | transitive (dev, via `eslint-plugin-react-hooks`) | **No (dev ESLint rule option validation only)** — never shipped in `dist/`. | Yes (`npm audit fix`) | **Upgraded** via `npm audit fix`. |

---

## 3. `recharts@2.15.4` Deprecation Assessment & Lifecycle Governance

Empirical inspection of `npm view recharts@2.15.4 deprecated`, `npm view recharts dist-tags --json`, `npm view recharts time --json`, `npm ls recharts --all --json`, `package-lock.json`, `npm audit --omit=dev --json`, and GitHub Releases (`https://api.github.com/repos/recharts/recharts/releases?per_page=15`) on **`2026-12-03`** (recorded verbatim in [`docs/verification/deps/recharts-v2-verification.txt`](verification/deps/recharts-v2-verification.txt) and [`docs/verification/deps/recharts-transitive-audit.json`](verification/deps/recharts-transitive-audit.json)) returned:

> `1.x and 2.x branches are no longer active. Bump to Recharts v3 to receive latest features and bugfixes. See https://github.com/recharts/recharts/wiki/3.0-migration-guide`

**Empirical Security & Migration Spike Findings (`2026-12-03`)**:
- **Transitive Advisory Audit**: Neither `npm audit --omit=dev` nor full `npm audit` reports any security advisory (`0` advisories as verified on `2026-12-03` in [`docs/verification/deps/recharts-v2-verification.txt`](verification/deps/recharts-v2-verification.txt) and [`docs/verification/deps/recharts-transitive-audit.json`](verification/deps/recharts-transitive-audit.json)) across `recharts@2.15.4` or any of its **39 unique transitive packages** (`40` lockfile instances, including `victory-vendor@36.9.2`, `d3-*`, `recharts-scale@0.4.5`, `react-smooth@4.0.4`, `lodash@4.18.1`, `clsx@2.1.1`, `eventemitter3@4.0.7`, `fast-equals@5.4.1`, and `tiny-invariant@1.3.3`).
- **React 18 Peer Compatibility**: `recharts@2.15.4` declares `peerDependencies` `"react": "^16.0.0 || ^17.0.0 || ^18.0.0 || ^19.0.0"` and `"react-dom": "^16.0.0 || ^17.0.0 || ^18.0.0 || ^19.0.0"`, verified clean against `react@18.3.1` / `react-dom@18.3.1` (`npm ls react react-dom recharts` in [`docs/verification/deps/recharts-v2-verification.txt`](verification/deps/recharts-v2-verification.txt)).
- **Throwaway `spike/recharts-v3` Evaluation**: An isolated upgrade experiment to `recharts@3.11.3` ([`docs/verification/deps/recharts-v3-spike.md`](verification/deps/recharts-v3-spike.md)) demonstrated a **`+71.67 kB` raw / `+26.31 kB` gzip (`+23.27%`)** `recharts` vendor chunk size regression (`421.23 kB` / `113.05 kB` gzip -> `492.90 kB` / `139.36 kB` gzip) due to `@reduxjs/toolkit`, `react-redux`, `reselect`, `immer`, and `es-toolkit`, plus a new mandatory `react-is` peer dependency, `<Cell>` deprecation in `src/pages/HistoricalAnalysis.jsx`, and measurable SVG rendering/layout diffs across chart views.
- **Automated Guard Rails**:
  1. `package.json` and `package-lock.json` pin exact `"recharts": "2.15.4"` (no `^` or `~` range).
  2. `.github/dependabot.yml` enables weekly npm security updates while ignoring unscheduled `recharts >= 3.0.0` major bumps.
  3. `.github/workflows/security-audit.yml` runs a monthly scheduled (`cron: '0 6 1 * *'`) + `workflow_dispatch` production `npm audit --omit=dev --audit-level=high` and `node e2e/check_npm_audit_allowlist.mjs` gate, triggering immediate re-evaluation if any advisory ever surfaces in `recharts@2.15.4` or its transitive tree.

### Structured Dependency Lifecycle Decision Table

| package | decision | rationale | review date | owner |
| --- | --- | --- | --- | --- |
| `recharts@2.15.4` | **Retain & Pin Exact `2.15.4` (NO-GO on v3 major upgrade)** | `0` security advisories across `recharts@2.15.4` and all 39 unique transitive dependencies (`40` lockfile instances) verified on `2026-12-03` ([`docs/verification/deps/recharts-v2-verification.txt`](verification/deps/recharts-v2-verification.txt), [`docs/verification/deps/recharts-transitive-audit.json`](verification/deps/recharts-transitive-audit.json)); `spike/recharts-v3` (`recharts@3.11.3`) adds `+71.67 kB` raw / `+26.31 kB` gzip (`+23.27%`, exceeding the `+10%` vendor chunk budget), adds `react-is` peer requirement, deprecates `<Cell>`, and alters rendered SVG output ([`docs/verification/deps/recharts-v3-spike.md`](verification/deps/recharts-v3-spike.md)). Guarded by `.github/dependabot.yml` and monthly `.github/workflows/security-audit.yml`. | `2027-06-03` | `Frontend & Security Engineering (@kingshuk-332)` |

---

## 4. `xlsx` -> `exceljs` Bundle Chunk Size Comparison (`npx vite build`)

`src/lib/export.js` preserves dynamic `await import('exceljs')` and `vite.config.js` isolates `exceljs` into the lazy `vendor-exceljs` chunk (enforced by `bundle-baseline.json` and `npm run check:size`, with zero `<link rel="modulepreload">` tags in `dist/index.html`) so initial page loads never download spreadsheet generation code:

The root `overrides` entry in `package.json` pins ExcelJS's transitive `unzipper` dependency to `^0.12.5` to remediate GHSA-2756-j7rr-9464, which affects versions through `0.12.4`. The XLSX round-trip check below verifies workbook parsing with the patched version.

| Chunk | Before (`xlsx@0.18.5` / `vite@5.4.21`) | Current (`exceljs@4.4.0` / `vite@6.4.6`) | Notes |
| --- | ---: | ---: | --- |
| `dist/assets/index-*.js` (initial entry) | `253.52 kB` (`85.88 kB` gzip) | `280.79 kB` (`92.34 kB` gzip) | Entry bundle stays well under `120 kB` gzip budget; `exceljs` excluded from initial load |
| `dist/assets/export-*.js` (lazy helper) | `1.73 kB` (`0.92 kB` gzip) | `2.42 kB` (`1.28 kB` gzip) | Loaded only on `/reports` & `/alerts` |
| `dist/assets/vendor-exceljs-*.js` (lazy XLSX engine) | `429.03 kB` (`143.08 kB` gzip) | `940.19 kB` (`271.33 kB` gzip) | Fetched on-demand **only** when user clicks **Export XLSX** (`docs/verification/bundle/network.md`) |
| `dist/assets/export-pdf-*.js` (lazy PDF engine) | `358.63 kB` (`118.50 kB` gzip) | `390.83 kB` (`128.85 kB` gzip) | Upgraded `jspdf@2.5.2` -> `jspdf@4.2.1`; fetched on-demand only |

Automated round-trip verification (`node e2e/verify_xlsx_export.mjs`) invokes `downloadExcel()` from `src/lib/export.js`, writes the generated `.xlsx` OOXML archive to disk, and re-reads every worksheet, header cell, and data cell back via `ExcelJS.Workbook.xlsx.readFile()`.

---

## 5. Accepted Risk Allow-List

CI executes `node e2e/check_npm_audit_allowlist.mjs`, which runs `npm audit --omit=dev --json` and **fails the build on any `high` or `critical` production advisory** that is not explicitly listed in the table below with an unexpired `YYYY-MM-DD` review date.

Currently, **zero** `high`, `critical`, `moderate`, or `low` advisories exist in `npm audit --omit=dev` (`total: 0`). Non-advisory lifecycle notices tracked for periodic review:

| package | severity | reason | mitigation | review date |
| --- | --- | --- | --- | --- |
| `(none)` | `none` | Zero open `npm audit` vulnerabilities remain in production or dev dependencies after R5 remediation (`recharts@2.15.4` carries a maintainer v2 EOL deprecation notice with `0` security advisories verified on `2026-12-03` in [`docs/verification/deps/recharts-v2-verification.txt`](verification/deps/recharts-v2-verification.txt)). | Enforced continuously in CI and monthly via `.github/workflows/security-audit.yml` (`node e2e/check_npm_audit_allowlist.mjs`) with next `recharts` lifecycle review on `2027-06-03`. | `2027-06-03` |
