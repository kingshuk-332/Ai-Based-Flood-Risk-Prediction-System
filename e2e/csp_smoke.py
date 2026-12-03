"""Live Playwright Chromium CSP & Security Headers end-to-end verification (R1d + S1).

1. Seeds an isolated temporary SQLite database (admin + standard user + 33 districts).
2. Builds the production frontend bundle (`npx vite build`) with `VITE_API_URL` and
   `VITE_CSP_CONNECT_SRC` pointing to an ephemeral local `uvicorn` port — proving
   build-time CSP configurability and confirming localhost:8000 is omitted.
3. Starts `uvicorn backend.main:app` (production mode) and `npx vite preview`.
4. Parses BOTH the served HTML `<meta http-equiv="Content-Security-Policy">` and the
   live `/api/health` HTTP `Content-Security-Policy` header, asserting:
   - `script-src == ["'self'"]` (no `'unsafe-inline'`, no `'unsafe-eval'`, no `*`)
   - `style-src == ["'self'", "https://fonts.googleapis.com"]`
   - `style-src-elem == ["'self'", "https://fonts.googleapis.com"]`
   - `style-src-attr == ["'none'"]`
   - Broad `'unsafe-inline'` is completely absent across the entire production CSP!
5. Attaches console, pageerror, and `securitypolicyviolation` listeners in Chromium and
   visits all 12 core routes (`/`, `/login`, `/dashboard`, `/flood-map`, `/live-monitoring`,
   `/weather`, `/river-levels`, `/historical`, `/reports`, `/settings`, `/predictions`,
   `/admin`) while exercising interactive UI flows (Leaflet markers/tooltips/layers/drawer,
   Recharts & ApexCharts hover tooltips, live PDF & XLSX exports, toasts, and ML prediction) —
   asserting `0` CSP violations and `0` runtime `<style>` tags injected on `/live-monitoring`.
6. Saves full-window screenshots for all 12 pages under `docs/verification/csp/`.
7. Runs four negative CSP enforcement tests on a fresh page proving:
   - Inline `<script>` injection is blocked by `script-src`
   - Disallowed `fetch("https://example.com")` is blocked by `connect-src`
   - Inline `<style>body{background:red}</style>` injection is blocked by `style-src-elem`
   - Inline `setAttribute('style', ...)` mutation is blocked by `style-src-attr 'none'`
"""
from __future__ import annotations

import json
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

from playwright.sync_api import Page, Response, sync_playwright

REPO_ROOT = Path(__file__).resolve().parent.parent
SCREENSHOT_DIR = REPO_ROOT / "docs" / "verification" / "csp"

TILE_HOST_MARKERS = (
    "tile.openstreetmap.org",
    "basemaps.cartocdn.com",
    "tile.opentopomap.org",
    "server.arcgisonline.com",
)


def parse_csp_directives(csp_value: str) -> dict[str, list[str]]:
    parsed: dict[str, list[str]] = {}
    for raw_part in csp_value.split(";"):
        part = raw_part.strip()
        if not part:
            continue
        tokens = part.split()
        parsed[tokens[0].lower()] = tokens[1:]
    return parsed


def assert_tightened_style_csp(csp_value: str, source_label: str) -> None:
    assert "'unsafe-inline'" not in csp_value, (
        f"Unexpected 'unsafe-inline' in {source_label}: {csp_value}"
    )
    assert "'unsafe-eval'" not in csp_value, (
        f"Unexpected 'unsafe-eval' in {source_label}: {csp_value}"
    )
    directives = parse_csp_directives(csp_value)
    assert directives.get("script-src") == ["'self'"], (
        f"Unexpected script-src in {source_label}: {directives.get('script-src')}"
    )
    expected_style = ["'self'", "https://fonts.googleapis.com"]
    assert directives.get("style-src") == expected_style, (
        f"Unexpected style-src in {source_label}: {directives.get('style-src')}"
    )
    assert directives.get("style-src-elem") == expected_style, (
        f"Unexpected style-src-elem in {source_label}: {directives.get('style-src-elem')}"
    )
    assert directives.get("style-src-attr") == ["'none'"], (
        f"Unexpected style-src-attr in {source_label}: {directives.get('style-src-attr')}"
    )


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def npx_executable() -> str:
    return "npx.cmd" if os.name == "nt" else "npx"


def stop_process_tree(proc: subprocess.Popen[bytes] | None) -> None:
    if proc is None or proc.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(
            ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
    else:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


def wait_for_http(url: str, timeout_s: float = 35.0) -> tuple[dict[str, str], str]:
    deadline = time.monotonic() + timeout_s
    last_err: Exception | None = None
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=3.0) as resp:
                if resp.status < 500:
                    body = resp.read().decode("utf-8", errors="ignore")
                    return {k.lower(): v for k, v in resp.headers.items()}, body
        except (urllib.error.URLError, OSError) as exc:
            last_err = exc
        time.sleep(0.3)
    raise RuntimeError(f"Timed out waiting for {url}: {last_err}")


def assert_clean_page(
    page: Page,
    label: str,
    page_errors: list[str],
    console_csp_errors: list[str],
) -> None:
    violations = page.evaluate("() => window.__cspViolations || []")
    if violations:
        raise AssertionError(
            f"Unexpected CSP violation(s) on {label}: {json.dumps(violations, indent=2)}"
        )
    if console_csp_errors:
        raise AssertionError(f"Unexpected console CSP error(s) on {label}: {console_csp_errors}")
    if page_errors:
        raise AssertionError(f"Uncaught pageerror(s) on {label}: {page_errors}")


def main() -> int:
    tmp_dir = Path(tempfile.mkdtemp(prefix="floodpred-r1-csp-"))
    db_file = tmp_dir / "csp_smoke.db"
    dist_dir = tmp_dir / "dist-csp"
    db_url = f"sqlite+aiosqlite:///{db_file.as_posix()}"

    admin_pw = f"AdminCsp!{secrets.token_hex(6)}"
    user_pw = f"UserCsp!{secrets.token_hex(6)}"
    secret_key = secrets.token_urlsafe(48)

    api_port = find_free_port()
    preview_port = find_free_port()
    api_origin = f"http://127.0.0.1:{api_port}"
    preview_origin = f"http://127.0.0.1:{preview_port}"

    uvicorn_proc: subprocess.Popen[bytes] | None = None
    preview_proc: subprocess.Popen[bytes] | None = None

    try:
        # 1. Seed temporary SQLite database (ENVIRONMENT=development so both admin & user seed)
        print(f"[csp_smoke] Seeding temporary SQLite DB at {db_file.name}...", flush=True)
        seed_env = os.environ.copy()
        seed_env.update(
            {
                "ENVIRONMENT": "development",
                "DATABASE_URL": db_url,
                "SECRET_KEY": secret_key,
                "SEED_ADMIN_PASSWORD": admin_pw,
                "SEED_USER_PASSWORD": user_pw,
            }
        )
        seed_res = subprocess.run(
            [sys.executable, "-m", "backend.seed"],
            cwd=str(REPO_ROOT),
            env=seed_env,
            capture_output=True,
            text=True,
            check=False,
        )
        if seed_res.returncode != 0:
            raise RuntimeError(f"backend.seed failed:\n{seed_res.stdout}\n{seed_res.stderr}")

        # 2. Build production bundle with build-time VITE_CSP_CONNECT_SRC
        print(
            f"[csp_smoke] Building production SPA with VITE_CSP_CONNECT_SRC={api_origin}...",
            flush=True,
        )
        build_env = os.environ.copy()
        build_env.update(
            {
                "VITE_USE_BACKEND": "true",
                "VITE_API_URL": f"{api_origin}/api",
                "VITE_CSP_CONNECT_SRC": api_origin,
            }
        )
        build_res = subprocess.run(
            [npx_executable(), "vite", "build", "--outDir", str(dist_dir)],
            cwd=str(REPO_ROOT),
            env=build_env,
            capture_output=True,
            text=True,
            check=False,
        )
        if build_res.returncode != 0:
            raise RuntimeError(f"vite build failed:\n{build_res.stdout}\n{build_res.stderr}")

        built_html = (dist_dir / "index.html").read_text(encoding="utf-8")
        meta_match = re.search(
            r'<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"',
            built_html,
            flags=re.IGNORECASE,
        )
        assert meta_match is not None, "Built dist/index.html missing Content-Security-Policy <meta>"
        built_csp = meta_match.group(1)
        assert api_origin in built_csp, f"Expected {api_origin} in built CSP: {built_csp}"
        assert "http://localhost:8000" not in built_csp, f"Unexpected localhost:8000 in prod CSP: {built_csp}"
        assert "ws://localhost:5173" not in built_csp, f"Unexpected HMR ws:// in prod CSP: {built_csp}"
        assert_tightened_style_csp(built_csp, "built dist/index.html <meta>")
        print(
            "[csp_smoke] Verified dist/index.html build-time CSP <meta> tag (Tier (i) style-src*, no 'unsafe-inline').",
            flush=True,
        )

        # 3. Start Uvicorn (production mode) & Vite Preview
        api_env = os.environ.copy()
        api_env.update(
            {
                "ENVIRONMENT": "production",
                "DATABASE_URL": db_url,
                "SECRET_KEY": secret_key,
                "CORS_ORIGINS": preview_origin,
                "VITE_CSP_CONNECT_SRC": api_origin,
            }
        )
        uvicorn_proc = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "backend.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(api_port),
            ],
            cwd=str(REPO_ROOT),
            env=api_env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        health_headers, _ = wait_for_http(f"{api_origin}/api/health")
        http_csp = health_headers.get("content-security-policy", "")
        assert "frame-ancestors 'none'" in http_csp
        assert_tightened_style_csp(http_csp, "live /api/health Content-Security-Policy header")
        assert health_headers.get("x-content-type-options") == "nosniff"
        assert health_headers.get("referrer-policy") == "strict-origin-when-cross-origin"
        assert "geolocation=(self)" in health_headers.get("permissions-policy", "")
        print(
            "[csp_smoke] Verified HTTP security headers & tightened style-src* on live uvicorn /api/health.",
            flush=True,
        )

        preview_proc = subprocess.Popen(
            [
                npx_executable(),
                "vite",
                "preview",
                "--host",
                "127.0.0.1",
                "--port",
                str(preview_port),
                "--strictPort",
                "--outDir",
                str(dist_dir),
            ],
            cwd=str(REPO_ROOT),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        _, served_html = wait_for_http(f"{preview_origin}/login")
        served_meta = re.search(
            r'<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"',
            served_html,
            flags=re.IGNORECASE,
        )
        assert served_meta is not None, "Served /login HTML missing Content-Security-Policy <meta>"
        assert_tightened_style_csp(served_meta.group(1), "served preview HTML <meta>")

        SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
        saved_screenshots: list[Path] = []
        tile_200_urls: list[str] = []

        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            context = browser.new_context(
                viewport={"width": 1440, "height": 900},
                accept_downloads=True,
            )
            context.add_init_script(
                """
                window.__cspViolations = [];
                document.addEventListener('securitypolicyviolation', (e) => {
                  window.__cspViolations.push({
                    effectiveDirective: e.effectiveDirective,
                    violatedDirective: e.violatedDirective,
                    blockedURI: e.blockedURI,
                    sourceFile: e.sourceFile || '',
                    lineNumber: e.lineNumber || 0,
                    columnNumber: e.columnNumber || 0,
                    sample: e.sample || ''
                  });
                });
                """
            )

            page = context.new_page()
            page_errors: list[str] = []
            console_csp_errors: list[str] = []

            def on_console(msg) -> None:
                text = msg.text or ""
                if "Content Security Policy" in text or "Refused to " in text:
                    console_csp_errors.append(text)

            def on_response(resp: Response) -> None:
                if resp.status == 200 and any(host in resp.url for host in TILE_HOST_MARKERS):
                    tile_200_urls.append(resp.url)

            page.on("pageerror", lambda exc: page_errors.append(str(exc)))
            page.on("console", on_console)
            page.on("response", on_response)

            def snap(filename: str) -> None:
                dest = SCREENSHOT_DIR / filename
                page.screenshot(path=str(dest), full_page=False)
                assert dest.is_file() and dest.stat().st_size > 5000, f"Invalid screenshot {dest}"
                saved_screenshots.append(dest)
                print(
                    f"  [screenshot] {dest.relative_to(REPO_ROOT)} ({dest.stat().st_size} bytes)",
                    flush=True,
                )

            # Visit `/` unauthenticated first -> redirects cleanly to `/login`, capture `02_login.png`
            page.goto(f"{preview_origin}/", wait_until="domcontentloaded")
            page.wait_for_url("**/login**", timeout=10000)
            page.get_by_text("FloodPred Sign In").wait_for(state="visible", timeout=10000)
            assert_clean_page(page, "/login (unauthenticated redirect)", page_errors, console_csp_errors)
            snap("02_login.png")

            # Log in as seeded `user` -> ProtectedRoute redirects back to `/` (`01_landing.png`)
            page.get_by_placeholder("admin").fill("user")
            page.get_by_placeholder("••••••••").fill(user_pw)
            page.locator('form button[type="submit"]').click()
            page.get_by_role("button", name="user", exact=True).wait_for(state="visible", timeout=15000)
            page.locator("main").wait_for(state="visible", timeout=10000)
            time.sleep(0.9)
            snap("01_landing.png")
            # Exercise tooltip & navbar overlays on `/`
            msb = page.locator("main button").first
            if msb.count() > 0:
                msb.hover()
                msb.click()
                time.sleep(0.15)
                msb.click()
            theme_btn = page.locator('button[aria-label="Toggle Theme"]')
            if theme_btn.count() > 0:
                theme_btn.click()
                time.sleep(0.15)
                theme_btn.click()
            assert_clean_page(page, "/", page_errors, console_csp_errors)

            # Visit `/dashboard` -> assert Recharts `<svg>` + hover tooltips + Leaflet map render (`03_dashboard.png`)
            page.goto(f"{preview_origin}/dashboard", wait_until="domcontentloaded")
            page.locator("svg.recharts-surface").first.wait_for(state="visible", timeout=15000)
            time.sleep(1.2)
            svg_count_dash = page.locator("svg.recharts-surface").count()
            assert svg_count_dash >= 1, f"Expected Recharts <svg> on /dashboard, got {svg_count_dash}"
            snap("03_dashboard.png")
            for idx in range(min(svg_count_dash, 3)):
                box = page.locator("svg.recharts-surface").nth(idx).bounding_box()
                if box and box["width"] > 20 and box["height"] > 20:
                    page.mouse.move(box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.5)
                    time.sleep(0.12)
            assert_clean_page(page, "/dashboard", page_errors, console_csp_errors)

            # Visit `/flood-map` -> wait for Leaflet map + HTTP 200 map tile + interactive markers/layers/drawer (`04_flood_map.png`)
            page.goto(f"{preview_origin}/flood-map", wait_until="domcontentloaded")
            page.locator(".leaflet-container").first.wait_for(state="visible", timeout=15000)
            tile_deadline = time.monotonic() + 12.0
            while len(tile_200_urls) == 0 and time.monotonic() < tile_deadline:
                time.sleep(0.25)
            time.sleep(1.0)
            snap("04_flood_map.png")
            leaflet_pos = page.evaluate(
                "() => getComputedStyle(document.querySelector('.leaflet-pane')).position"
            )
            assert leaflet_pos == "absolute", f"Expected bundled leaflet.css position=='absolute', got {leaflet_pos!r}"
            paths = page.locator(".leaflet-container path.leaflet-interactive")
            for p_idx in range(min(paths.count(), 4)):
                pbox = paths.nth(p_idx).bounding_box()
                if pbox and pbox["width"] > 4 and pbox["height"] > 4:
                    page.mouse.move(pbox["x"] + pbox["width"] / 2, pbox["y"] + pbox["height"] / 2)
                    time.sleep(0.15)
                    break
            layer_btn = page.locator('button[title="Toggle Map Layers"]')
            if layer_btn.count() > 0:
                layer_btn.click()
                time.sleep(0.15)
                layer_btn.click()
            assert_clean_page(page, "/flood-map", page_errors, console_csp_errors)

            # Visit `/live-monitoring` -> renders LiveMap + 6 ApexCharts with 0 <style> tags + hover tooltips (`05_live_monitoring.png`)
            page.goto(f"{preview_origin}/live-monitoring", wait_until="domcontentloaded")
            page.get_by_text("Real-Time Disaster Monitoring Dashboard").wait_for(state="visible", timeout=15000)
            page.locator(".apexcharts-canvas").first.wait_for(state="visible", timeout=15000)
            time.sleep(1.2)
            snap("05_live_monitoring.png")
            apex_dom_state = page.evaluate(
                """
                () => ({
                  styleTagCount: document.querySelectorAll('style').length,
                  canvasPosition: getComputedStyle(document.querySelector('.apexcharts-canvas')).position
                })
                """
            )
            assert apex_dom_state["styleTagCount"] == 0, (
                f"Expected 0 runtime <style> elements on /live-monitoring, got {apex_dom_state}"
            )
            assert apex_dom_state["canvasPosition"] == "relative", (
                f"Expected ApexCharts static CSS applied (.apexcharts-canvas position=='relative'), got {apex_dom_state}"
            )
            apex_canvases = page.locator(".apexcharts-canvas")
            for a_idx in range(min(apex_canvases.count(), 4)):
                apex_canvases.nth(a_idx).scroll_into_view_if_needed()
                abox = apex_canvases.nth(a_idx).bounding_box()
                if abox and abox["width"] > 40 and abox["height"] > 40:
                    page.mouse.move(abox["x"] + abox["width"] * 0.4, abox["y"] + abox["height"] * 0.5)
                    time.sleep(0.12)
            assert_clean_page(page, "/live-monitoring", page_errors, console_csp_errors)

            # Visit `/weather`, `/river-levels`, `/historical`, `/reports`, `/settings` + interactive flows
            page.goto(f"{preview_origin}/weather", wait_until="domcontentloaded")
            page.locator("main h1").first.wait_for(state="visible", timeout=15000)
            time.sleep(0.9)
            assert_clean_page(page, "/weather", page_errors, console_csp_errors)
            snap("06_weather.png")

            page.goto(f"{preview_origin}/river-levels", wait_until="domcontentloaded")
            page.locator("main h1").first.wait_for(state="visible", timeout=15000)
            time.sleep(0.9)
            assert_clean_page(page, "/river-levels", page_errors, console_csp_errors)
            snap("07_river_levels.png")

            page.goto(f"{preview_origin}/historical", wait_until="domcontentloaded")
            page.locator("main h1").first.wait_for(state="visible", timeout=15000)
            page.locator("svg.recharts-surface").first.wait_for(state="visible", timeout=15000)
            time.sleep(0.9)
            snap("08_historical.png")
            hist_svgs = page.locator("svg.recharts-surface")
            for h_idx in range(min(hist_svgs.count(), 3)):
                hist_svgs.nth(h_idx).scroll_into_view_if_needed()
                hbox = hist_svgs.nth(h_idx).bounding_box()
                if hbox and hbox["width"] > 30 and hbox["height"] > 30:
                    page.mouse.move(hbox["x"] + hbox["width"] * 0.5, hbox["y"] + hbox["height"] * 0.5)
                    time.sleep(0.12)
            assert_clean_page(page, "/historical", page_errors, console_csp_errors)

            # `/reports` -> exercise real PDF (`downloadPdf`) & Excel (`downloadExcel`) exports + Toast!
            page.goto(f"{preview_origin}/reports", wait_until="domcontentloaded")
            page.locator("main h1").first.wait_for(state="visible", timeout=15000)
            time.sleep(0.9)
            snap("09_reports.png")
            with page.expect_download(timeout=20000) as pdf_dl_info:
                page.get_by_role("button", name="Download PDF").first.click()
            assert pdf_dl_info.value.suggested_filename.endswith(".pdf")
            with page.expect_download(timeout=20000) as xlsx_dl_info:
                page.get_by_role("button", name="Export XLSX").click()
            assert xlsx_dl_info.value.suggested_filename.endswith(".xlsx")
            time.sleep(0.3)
            assert_clean_page(page, "/reports (PDF & XLSX exports)", page_errors, console_csp_errors)
            print("[csp_smoke] Verified live PDF (jspdf) & XLSX (exceljs) exports with 0 CSP violations.", flush=True)

            # `/settings` -> exercise theme switch + toast notification
            page.goto(f"{preview_origin}/settings", wait_until="domcontentloaded")
            page.locator("main h1").first.wait_for(state="visible", timeout=15000)
            time.sleep(0.9)
            snap("10_settings.png")
            page.get_by_role("button", name=re.compile("Save Settings", re.I)).click()
            time.sleep(0.25)
            assert_clean_page(page, "/settings", page_errors, console_csp_errors)

            # Visit `/predictions` -> execute real ML prediction round trip (`POST /api/predict`)!
            page.goto(f"{preview_origin}/predictions", wait_until="domcontentloaded")
            page.get_by_role("button", name="Compute Risk Prediction").wait_for(state="visible", timeout=15000)
            page.get_by_role("button", name="Compute Risk Prediction").click()
            page.get_by_text("AI Recommendation").wait_for(state="visible", timeout=15000)
            page.get_by_text("Composite Flood Risk Score").wait_for(state="visible", timeout=10000)
            time.sleep(0.6)
            assert_clean_page(page, "/predictions (post-inference)", page_errors, console_csp_errors)
            snap("11_predictions.png")
            print("[csp_smoke] Verified real ML prediction round-trip on /predictions.", flush=True)

            # Log out `user`, log in as `admin`, and visit `/admin` (`12_admin.png`)
            page.get_by_role("button", name="user", exact=True).click()
            page.locator("header").get_by_role("button", name="Logout", exact=True).click()
            page.wait_for_url("**/login**", timeout=10000)

            page.get_by_placeholder("admin").fill("admin")
            page.get_by_placeholder("••••••••").fill(admin_pw)
            page.locator('form button[type="submit"]').click()
            page.locator("header").get_by_text("Admin", exact=True).wait_for(state="visible", timeout=15000)

            page.goto(f"{preview_origin}/admin", wait_until="domcontentloaded")
            page.get_by_text("System Alert Threshold").wait_for(state="visible", timeout=15000)
            page.get_by_text("User Management").wait_for(state="visible", timeout=10000)
            time.sleep(0.8)
            snap("12_admin.png")
            override_sel = page.locator("main select").first
            if override_sel.count() > 0:
                override_sel.select_option("high")
                time.sleep(0.2)
            assert_clean_page(page, "/admin", page_errors, console_csp_errors)

            assert len(tile_200_urls) >= 1, "Expected at least 1 Leaflet map tile HTTP 200 response"
            print(
                f"[csp_smoke] Interactive navigation complete across 12 pages: 0 CSP violations, "
                f"{len(tile_200_urls)} map tile 200 responses, {len(saved_screenshots)} screenshots saved.",
                flush=True,
            )

            # ── 6. FOUR NEGATIVE BROWSER ENFORCEMENT TESTS ON A FRESH PAGE ──
            neg_page = context.new_page()
            neg_page.goto(f"{preview_origin}/login", wait_until="domcontentloaded")
            neg_page.get_by_text("FloodPred Sign In").wait_for(state="visible", timeout=10000)

            # Negative Test 1: Inline <script>window.__x=1</script> injection via appendChild
            neg1 = neg_page.evaluate(
                """
                async () => {
                  window.__cspViolations = [];
                  const s = document.createElement('script');
                  s.textContent = 'window.__x = 1;';
                  document.body.appendChild(s);
                  await new Promise((r) => setTimeout(r, 250));
                  return {
                    xValue: typeof window.__x,
                    violations: window.__cspViolations.slice()
                  };
                }
                """
            )
            assert neg1["xValue"] == "undefined", f"Negative test 1 FAILED: window.__x executed ({neg1})"
            script_violations = [
                v for v in neg1["violations"] if "script-src" in v.get("effectiveDirective", "")
            ]
            assert len(script_violations) >= 1, (
                f"Negative test 1 expected script-src CSP violation, got {neg1['violations']}"
            )
            print(
                f"PASS [Negative Test 1]: Inline <script> blocked (window.__x === undefined, "
                f"directive={script_violations[0]['effectiveDirective']}).",
                flush=True,
            )

            # Negative Test 2: Disallowed outbound fetch("https://example.com")
            neg2 = neg_page.evaluate(
                """
                async () => {
                  window.__cspViolations = [];
                  let rejected = false;
                  let errorMessage = '';
                  try {
                    await fetch('https://example.com');
                  } catch (err) {
                    rejected = true;
                    errorMessage = String(err);
                  }
                  await new Promise((r) => setTimeout(r, 250));
                  return {
                    rejected,
                    errorMessage,
                    violations: window.__cspViolations.slice()
                  };
                }
                """
            )
            assert neg2["rejected"] is True, (
                f"Negative test 2 FAILED: fetch('https://example.com') did not reject ({neg2})"
            )
            connect_violations = [
                v
                for v in neg2["violations"]
                if "connect-src" in v.get("effectiveDirective", "")
                and "example.com" in v.get("blockedURI", "")
            ]
            assert len(connect_violations) >= 1, (
                f"Negative test 2 expected connect-src CSP violation for example.com, got {neg2['violations']}"
            )
            print(
                f"PASS [Negative Test 2]: fetch('https://example.com') rejected ({neg2['errorMessage']}) "
                f"with connect-src violation ({connect_violations[0]['blockedURI']}).",
                flush=True,
            )

            # Negative Test 3: Inline <style>body{background:red}</style> blocked by style-src-elem
            neg3 = neg_page.evaluate(
                """
                async () => {
                  window.__cspViolations = [];
                  const st = document.createElement('style');
                  st.textContent = 'body { background-color: rgb(255, 0, 0) !important; }';
                  document.head.appendChild(st);
                  await new Promise((r) => setTimeout(r, 250));
                  const computedBg = getComputedStyle(document.body).backgroundColor;
                  st.remove();
                  return {
                    computedBg,
                    violations: window.__cspViolations.slice()
                  };
                }
                """
            )
            assert neg3["computedBg"] != "rgb(255, 0, 0)", (
                f"Negative test 3 FAILED: inline <style> applied ({neg3})"
            )
            style_elem_violations = [
                v for v in neg3["violations"] if v.get("effectiveDirective") == "style-src-elem"
            ]
            assert len(style_elem_violations) >= 1, (
                f"Negative test 3 expected style-src-elem CSP violation, got {neg3['violations']}"
            )
            print(
                f"PASS [Negative Test 3]: Inline <style> blocked (computedBg={neg3['computedBg']}, "
                f"directive={style_elem_violations[0]['effectiveDirective']}).",
                flush=True,
            )

            # Negative Test 4: Inline style="..." attribute blocked by style-src-attr 'none'
            neg4 = neg_page.evaluate(
                """
                async () => {
                  window.__cspViolations = [];
                  const el = document.createElement('div');
                  document.body.appendChild(el);
                  el.setAttribute('style', 'background-color: rgb(0, 255, 0) !important;');
                  await new Promise((r) => setTimeout(r, 250));
                  const computedBg = getComputedStyle(el).backgroundColor;
                  el.remove();
                  return {
                    computedBg,
                    violations: window.__cspViolations.slice()
                  };
                }
                """
            )
            assert neg4["computedBg"] != "rgb(0, 255, 0)", (
                f"Negative test 4 FAILED: inline style attribute applied ({neg4})"
            )
            style_attr_violations = [
                v for v in neg4["violations"] if v.get("effectiveDirective") == "style-src-attr"
            ]
            assert len(style_attr_violations) >= 1, (
                f"Negative test 4 expected style-src-attr CSP violation, got {neg4['violations']}"
            )
            print(
                f"PASS [Negative Test 4]: Inline style attribute blocked (computedBg={neg4['computedBg']}, "
                f"directive={style_attr_violations[0]['effectiveDirective']}).",
                flush=True,
            )

            neg_page.close()
            context.close()
            browser.close()

        print("ALL R1 + S1 CSP LIVE CHROMIUM & NEGATIVE ENFORCEMENT CHECKS PASSED.", flush=True)
        return 0
    finally:
        stop_process_tree(preview_proc)
        stop_process_tree(uvicorn_proc)
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
