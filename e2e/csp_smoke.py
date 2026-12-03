"""Live Playwright Chromium CSP & Security Headers end-to-end verification (R1d).

1. Seeds an isolated temporary SQLite database (admin + standard user + 33 districts).
2. Builds the production frontend bundle (`npx vite build`) with `VITE_API_URL` and
   `VITE_CSP_CONNECT_SRC` pointing to an ephemeral local `uvicorn` port — proving
   build-time CSP configurability and confirming localhost:8000 is omitted.
3. Starts `uvicorn backend.main:app` (production mode) and `npx vite preview`.
4. Verifies HTTP security headers (`Content-Security-Policy` with `frame-ancestors 'none'`,
   `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) on `/api/health`.
5. Attaches console, pageerror, and `securitypolicyviolation` listeners in Chromium and
   visits `/`, `/login`, `/dashboard`, `/flood-map`, `/live-monitoring`, `/weather`,
   `/river-levels`, `/historical`, `/reports`, `/settings`, `/predictions` (running a
   live ML prediction round-trip), and `/admin` (as admin) — failing immediately on ANY
   unexpected CSP violation or uncaught page error.
6. Asserts at least one Leaflet map tile returned HTTP 200 and `<svg>` charts rendered,
   saving full-window screenshots for all 12 pages under `docs/verification/csp/`.
7. Runs two negative CSP tests on a fresh page proving inline `<script>` injection and
   `fetch("https://example.com")` are blocked and recorded via `securitypolicyviolation`.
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


def wait_for_http(url: str, timeout_s: float = 35.0) -> dict[str, str]:
    deadline = time.monotonic() + timeout_s
    last_err: Exception | None = None
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=3.0) as resp:
                if resp.status < 500:
                    return {k.lower(): v for k, v in resp.headers.items()}
        except (urllib.error.URLError, OSError) as exc:
            last_err = exc
        time.sleep(0.3)
    raise RuntimeError(f"Timed out waiting for {url}: {last_err}")


def assert_clean_page(page: Page, label: str, page_errors: list[str], console_csp_errors: list[str]) -> None:
    violations = page.evaluate("() => window.__cspViolations || []")
    if violations:
        raise AssertionError(f"Unexpected CSP violation(s) on {label}: {json.dumps(violations, indent=2)}")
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
        assert "'unsafe-eval'" not in built_csp, f"Unexpected unsafe-eval in prod CSP: {built_csp}"
        print("[csp_smoke] Verified dist/index.html build-time CSP <meta> tag.", flush=True)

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
        health_headers = wait_for_http(f"{api_origin}/api/health")
        assert "frame-ancestors 'none'" in health_headers.get("content-security-policy", "")
        assert health_headers.get("x-content-type-options") == "nosniff"
        assert health_headers.get("referrer-policy") == "strict-origin-when-cross-origin"
        assert "geolocation=(self)" in health_headers.get("permissions-policy", "")
        print("[csp_smoke] Verified HTTP security headers on live uvicorn /api/health.", flush=True)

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
        wait_for_http(f"{preview_origin}/login")

        SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
        saved_screenshots: list[Path] = []
        tile_200_urls: list[str] = []

        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            context = browser.new_context(viewport={"width": 1440, "height": 900})
            context.add_init_script(
                """
                window.__cspViolations = [];
                document.addEventListener('securitypolicyviolation', (e) => {
                  window.__cspViolations.push({
                    effectiveDirective: e.effectiveDirective,
                    violatedDirective: e.violatedDirective,
                    blockedURI: e.blockedURI,
                    sourceFile: e.sourceFile || '',
                    lineNumber: e.lineNumber || 0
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
                print(f"  [screenshot] {dest.relative_to(REPO_ROOT)} ({dest.stat().st_size} bytes)", flush=True)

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
            assert_clean_page(page, "/", page_errors, console_csp_errors)
            snap("01_landing.png")

            # Visit `/dashboard` -> assert Recharts `<svg>` + Leaflet map render (`03_dashboard.png`)
            page.goto(f"{preview_origin}/dashboard", wait_until="domcontentloaded")
            page.locator("svg.recharts-surface").first.wait_for(state="visible", timeout=15000)
            time.sleep(1.2)
            svg_count_dash = page.locator("svg.recharts-surface").count()
            assert svg_count_dash >= 1, f"Expected Recharts <svg> on /dashboard, got {svg_count_dash}"
            assert_clean_page(page, "/dashboard", page_errors, console_csp_errors)
            snap("03_dashboard.png")

            # Visit `/flood-map` -> wait for Leaflet map + at least 1 HTTP 200 map tile (`04_flood_map.png`)
            page.goto(f"{preview_origin}/flood-map", wait_until="domcontentloaded")
            page.locator(".leaflet-container").first.wait_for(state="visible", timeout=15000)
            tile_deadline = time.monotonic() + 12.0
            while len(tile_200_urls) == 0 and time.monotonic() < tile_deadline:
                time.sleep(0.25)
            time.sleep(1.0)
            assert_clean_page(page, "/flood-map", page_errors, console_csp_errors)
            snap("04_flood_map.png")

            # Visit `/live-monitoring` -> renders LiveMap + ApexCharts (`05_live_monitoring.png`)
            page.goto(f"{preview_origin}/live-monitoring", wait_until="domcontentloaded")
            page.get_by_text("Real-Time Disaster Monitoring Dashboard").wait_for(state="visible", timeout=15000)
            page.locator("svg").first.wait_for(state="visible", timeout=10000)
            time.sleep(1.2)
            assert_clean_page(page, "/live-monitoring", page_errors, console_csp_errors)
            snap("05_live_monitoring.png")

            # Visit `/weather`, `/river-levels`, `/historical`, `/reports`, `/settings`
            route_checks = [
                ("/weather", "06_weather.png"),
                ("/river-levels", "07_river_levels.png"),
                ("/historical", "08_historical.png"),
                ("/reports", "09_reports.png"),
                ("/settings", "10_settings.png"),
            ]
            for route_path, shot_name in route_checks:
                page.goto(f"{preview_origin}{route_path}", wait_until="domcontentloaded")
                page.locator("main h1").first.wait_for(state="visible", timeout=15000)
                time.sleep(0.9)
                assert_clean_page(page, route_path, page_errors, console_csp_errors)
                snap(shot_name)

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
            assert_clean_page(page, "/admin", page_errors, console_csp_errors)
            snap("12_admin.png")

            assert len(tile_200_urls) >= 1, "Expected at least 1 Leaflet map tile HTTP 200 response"
            print(
                f"[csp_smoke] Normal navigation complete across 12 pages: 0 CSP violations, "
                f"{len(tile_200_urls)} map tile 200 responses, {len(saved_screenshots)} screenshots saved.",
                flush=True,
            )

            # ── 6. TWO NEGATIVE BROWSER TESTS ON A FRESH PAGE ──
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
            assert neg2["rejected"] is True, f"Negative test 2 FAILED: fetch('https://example.com') did not reject ({neg2})"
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

            neg_page.close()
            context.close()
            browser.close()

        print("ALL R1 CSP LIVE CHROMIUM & NEGATIVE ENFORCEMENT CHECKS PASSED.", flush=True)
        return 0
    finally:
        stop_process_tree(preview_proc)
        stop_process_tree(uvicorn_proc)
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
