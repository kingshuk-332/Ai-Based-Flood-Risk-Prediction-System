"""Playwright Chromium runtime verification for S2 lazy vendor chunks & fault resilience.

Proves end-to-end against `npx vite preview` + `uvicorn backend.main:app` on a seeded
temporary SQLite database:
1. Build-time HTML check: `dist/index.html` has zero `<link rel="modulepreload">` tags
   referencing `vendor-exceljs` or `vendor-apexcharts`.
2. Cold per-route `.js` network telemetry across `/login`, `/`, `/dashboard`,
   `/flood-map`, `/weather`, `/river-levels`, `/historical`, `/reports`, and
   `/live-monitoring`:
   - Neither `vendor-exceljs` nor `vendor-apexcharts` is requested on `/`, `/login`,
     `/dashboard`, `/flood-map`, `/weather`, `/river-levels`, `/historical`, or `/reports`
     (initial load of `/` and `/dashboard` transfers 0 bytes of `vendor-apexcharts`).
   - On `/live-monitoring`, `vendor-apexcharts` loads exactly once and `vendor-exceljs`
     is not requested.
   - On `/reports`, `vendor-exceljs` loads ONLY when clicking "Export XLSX".
   - Hovering the "Live Monitoring" navigation link on `/dashboard` schedules an
     idle-time prefetch of `vendor-apexcharts`.
3. Chunk-failure resilience & fault injection:
   - `vite:preloadError` one-shot `sessionStorage` guard (`floodpred_vite_preload_reloaded`)
     reloads at most once and never enters an infinite reload loop.
   - Aborting `*vendor-apexcharts*.js` on `/live-monitoring` displays `ChunkErrorBoundary`
     with a working "Retry" button while keeping Navbar/Sidebar navigation to `/dashboard`
     functional; unrouting and clicking "Retry" renders ApexCharts cleanly.
   - Aborting `*vendor-exceljs*.js` on `/reports` displays a visible error toast with
     0 unhandled promise rejections; unrouting and clicking "Export XLSX" again downloads
     a valid `.xlsx` workbook.
"""
from __future__ import annotations

import argparse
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
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path

from playwright.sync_api import Browser, BrowserContext, Page, Response, sync_playwright

REPO_ROOT = Path(__file__).resolve().parent.parent


@dataclass
class JsTransfer:
    filename: str
    url: str
    status: int
    transfer_bytes: int


@dataclass
class RouteNetworkSummary:
    route_label: str
    js_count: int
    chunk_filenames: list[str]
    total_transfer_bytes: int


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


def wait_for_http(url: str, timeout_s: float = 35.0) -> None:
    deadline = time.monotonic() + timeout_s
    last_err: Exception | None = None
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=3.0) as resp:
                if resp.status < 500:
                    return
        except (urllib.error.URLError, OSError) as exc:
            last_err = exc
        time.sleep(0.3)
    raise RuntimeError(f"Timed out waiting for {url}: {last_err}")


def extract_js_filename(url: str) -> str:
    parsed = urllib.parse.urlparse(url)
    return Path(parsed.path).name


def response_transfer_bytes(resp: Response, dist_assets_dir: Path) -> int:
    try:
        sizes = resp.request.sizes()
        body_size = int(sizes.get("responseBodySize", 0))
        headers_size = int(sizes.get("responseHeadersSize", 0))
        if body_size > 0:
            return body_size + max(0, headers_size)
    except Exception:
        pass
    cl = resp.headers.get("content-length")
    if cl and cl.isdigit():
        return int(cl)
    fname = extract_js_filename(resp.url)
    disk_file = dist_assets_dir / fname
    if disk_file.is_file():
        return disk_file.stat().st_size
    return 0


def attach_js_recorder(page: Page, sink: list[Response], preview_origin: str) -> None:
    def on_response(resp: Response) -> None:
        if not resp.url.startswith(preview_origin):
            return
        parsed_path = urllib.parse.urlparse(resp.url).path
        if not parsed_path.endswith(".js"):
            return
        sink.append(resp)

    page.on("response", on_response)


def materialize_transfers(raw_responses: list[Response], dist_assets_dir: Path) -> list[JsTransfer]:
    results: list[JsTransfer] = []
    for resp in raw_responses:
        results.append(
            JsTransfer(
                filename=extract_js_filename(resp.url),
                url=resp.url,
                status=resp.status,
                transfer_bytes=response_transfer_bytes(resp, dist_assets_dir),
            )
        )
    return results


def summarize_transfers(route_label: str, transfers: list[JsTransfer]) -> RouteNetworkSummary:
    filenames = [t.filename for t in transfers]
    total_bytes = sum(t.transfer_bytes for t in transfers)
    return RouteNetworkSummary(
        route_label=route_label,
        js_count=len(transfers),
        chunk_filenames=filenames,
        total_transfer_bytes=total_bytes,
    )


def format_markdown_table(rows: list[RouteNetworkSummary]) -> str:
    lines = [
        "| Route | JS Requests Count | JS Chunk Filenames | Total Transferred KB |",
        "| --- | ---: | --- | ---: |",
    ]
    for r in rows:
        kb = r.total_transfer_bytes / 1000.0
        chunks_str = ", ".join(f"`{name}`" for name in r.chunk_filenames) if r.chunk_filenames else "(none)"
        lines.append(f"| `{r.route_label}` | {r.js_count} | {chunks_str} | {kb:.2f} kB |")
    return "\n".join(lines)


def verify_index_html_no_heavy_preload(index_html_path: Path) -> list[str]:
    html = index_html_path.read_text(encoding="utf-8")
    link_tags = re.findall(r"<link\b[^>]*>", html, flags=re.IGNORECASE)
    preloads: list[str] = []
    for tag in link_tags:
        if not re.search(r'\brel\s*=\s*["\']modulepreload["\']', tag, flags=re.IGNORECASE):
            continue
        href_match = re.search(r'\bhref\s*=\s*["\']([^"\']+)["\']', tag, flags=re.IGNORECASE)
        if href_match:
            href = href_match.group(1)
            preloads.append(href)
            assert "vendor-exceljs" not in href, f"Forbidden vendor-exceljs modulepreload in index.html: {href}"
            assert "vendor-apexcharts" not in href, f"Forbidden vendor-apexcharts modulepreload in index.html: {href}"
    return preloads


def create_authenticated_storage_state(
    browser: Browser,
    preview_origin: str,
    username: str,
    password: str,
) -> dict:
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    page.goto(f"{preview_origin}/login", wait_until="domcontentloaded")
    page.get_by_text("FloodPred Sign In").wait_for(state="visible", timeout=15000)
    page.get_by_placeholder("admin").fill(username)
    page.get_by_placeholder("••••••••").fill(password)
    page.locator('form button[type="submit"]').click()
    page.get_by_role("button", name=username, exact=True).wait_for(state="visible", timeout=15000)
    state = ctx.storage_state()
    ctx.close()
    return state


def measure_cold_route(
    browser: Browser,
    preview_origin: str,
    dist_assets_dir: Path,
    route_path: str,
    storage_state: dict | None,
    ready_check,
) -> list[JsTransfer]:
    ctx: BrowserContext = browser.new_context(
        viewport={"width": 1440, "height": 900},
        storage_state=storage_state,
    )
    try:
        page = ctx.new_page()
        raw_responses: list[Response] = []
        page_errors: list[str] = []
        page.on("pageerror", lambda exc: page_errors.append(str(exc)))
        attach_js_recorder(page, raw_responses, preview_origin)

        page.goto(f"{preview_origin}{route_path}", wait_until="domcontentloaded")
        ready_check(page)
        page.wait_for_timeout(800)
        assert not page_errors, f"Uncaught pageerror(s) on {route_path}: {page_errors}"
        return materialize_transfers(raw_responses, dist_assets_dir)
    finally:
        ctx.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Run S2 lazy vendor chunk & fault-injection Playwright suite.")
    parser.add_argument("--json-out", type=str, default="", help="Optional path to write JSON telemetry output.")
    args = parser.parse_args()

    tmp_dir = Path(tempfile.mkdtemp(prefix="floodpred-s2-lazy-"))
    db_file = tmp_dir / "lazy_chunks.db"
    dist_dir = tmp_dir / "dist-lazy"
    db_url = f"sqlite+aiosqlite:///{db_file.as_posix()}"

    admin_pw = f"AdminLazy!{secrets.token_hex(6)}"
    user_pw = f"UserLazy!{secrets.token_hex(6)}"
    secret_key = secrets.token_urlsafe(48)

    api_port = find_free_port()
    preview_port = find_free_port()
    api_origin = f"http://127.0.0.1:{api_port}"
    preview_origin = f"http://127.0.0.1:{preview_port}"

    uvicorn_proc: subprocess.Popen[bytes] | None = None
    preview_proc: subprocess.Popen[bytes] | None = None

    try:
        # 1. Seed temporary SQLite DB
        print(f"[lazy_chunks_smoke] Seeding temporary SQLite DB at {db_file.name}...", flush=True)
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

        # 2. Build production SPA
        print("[lazy_chunks_smoke] Building production SPA...", flush=True)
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

        preloads = verify_index_html_no_heavy_preload(dist_dir / "index.html")
        print(
            f"[lazy_chunks_smoke] Verified dist/index.html modulepreload links ({len(preloads)}): {preloads}",
            flush=True,
        )

        # 3. Start Uvicorn + Vite Preview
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
        wait_for_http(f"{api_origin}/api/health")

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

        dist_assets_dir = dist_dir / "assets"
        summaries: list[RouteNetworkSummary] = []

        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            auth_state = create_authenticated_storage_state(browser, preview_origin, "user", user_pw)

            # ── PART 1: COLD PER-ROUTE NETWORK PROOF (S2a & S2e) ──
            eager_free_routes = [
                ("/login", None, lambda p: p.get_by_text("FloodPred Sign In").wait_for(state="visible", timeout=15000)),
                ("/", auth_state, lambda p: p.locator("main h1").first.wait_for(state="visible", timeout=15000)),
                ("/dashboard", auth_state, lambda p: p.locator("svg.recharts-surface").first.wait_for(state="visible", timeout=15000)),
                ("/flood-map", auth_state, lambda p: p.locator(".leaflet-container").first.wait_for(state="visible", timeout=15000)),
                ("/weather", auth_state, lambda p: p.locator("main h1").first.wait_for(state="visible", timeout=15000)),
                ("/river-levels", auth_state, lambda p: p.locator("main h1").first.wait_for(state="visible", timeout=15000)),
                ("/historical", auth_state, lambda p: p.locator("main h1").first.wait_for(state="visible", timeout=15000)),
                ("/reports", auth_state, lambda p: p.get_by_role("button", name="Export XLSX").wait_for(state="visible", timeout=15000)),
            ]

            for route_path, st_state, ready_fn in eager_free_routes:
                transfers = measure_cold_route(browser, preview_origin, dist_assets_dir, route_path, st_state, ready_fn)
                apex_hits = [t for t in transfers if "vendor-apexcharts" in t.filename]
                excel_hits = [t for t in transfers if "vendor-exceljs" in t.filename]
                assert len(apex_hits) == 0, (
                    f"FAIL: vendor-apexcharts unexpectedly requested on {route_path}: {[t.filename for t in apex_hits]}"
                )
                assert len(excel_hits) == 0, (
                    f"FAIL: vendor-exceljs unexpectedly requested on {route_path}: {[t.filename for t in excel_hits]}"
                )
                summaries.append(summarize_transfers(route_path, transfers))

            print(
                "PASS [S2a.1 & S2e]: 0 bytes of vendor-apexcharts and vendor-exceljs requested across "
                "/, /login, /dashboard, /flood-map, /weather, /river-levels, /historical, /reports.",
                flush=True,
            )

            # `/live-monitoring`: vendor-apexcharts loads EXACTLY ONCE, vendor-exceljs NOT requested
            live_transfers = measure_cold_route(
                browser,
                preview_origin,
                dist_assets_dir,
                "/live-monitoring",
                auth_state,
                lambda p: (
                    p.get_by_text("Real-Time Disaster Monitoring Dashboard").wait_for(state="visible", timeout=15000),
                    p.get_by_role("heading", name="Rainfall Trend", exact=True).wait_for(state="visible", timeout=15000),
                    p.locator(".apexcharts-canvas").first.wait_for(state="visible", timeout=15000),
                ),
            )
            live_apex = [t for t in live_transfers if "vendor-apexcharts" in t.filename]
            live_excel = [t for t in live_transfers if "vendor-exceljs" in t.filename]
            assert len(live_apex) == 1, (
                f"Expected vendor-apexcharts to load EXACTLY ONCE on /live-monitoring, got {len(live_apex)}: {live_apex}"
            )
            assert len(live_excel) == 0, (
                f"Expected vendor-exceljs NOT to load on /live-monitoring, got {live_excel}"
            )
            summaries.append(summarize_transfers("/live-monitoring", live_transfers))
            print(
                f"PASS [S2a.2]: /live-monitoring loaded {live_apex[0].filename} ({live_apex[0].transfer_bytes / 1000:.2f} kB) "
                "exactly once and 0 requests for vendor-exceljs.",
                flush=True,
            )

            # `/reports` click "Export XLSX": vendor-exceljs loads ONLY when clicked
            rep_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, storage_state=auth_state)
            try:
                rep_page = rep_ctx.new_page()
                rep_raw: list[Response] = []
                attach_js_recorder(rep_page, rep_raw, preview_origin)
                rep_page.goto(f"{preview_origin}/reports", wait_until="domcontentloaded")
                export_btn = rep_page.get_by_role("button", name="Export XLSX")
                export_btn.wait_for(state="visible", timeout=15000)
                rep_page.wait_for_timeout(600)

                pre_click_transfers = materialize_transfers(rep_raw, dist_assets_dir)
                pre_click_excel = [t for t in pre_click_transfers if "vendor-exceljs" in t.filename]
                assert len(pre_click_excel) == 0, f"vendor-exceljs loaded before clicking Export XLSX: {pre_click_excel}"
                pre_click_len = len(rep_raw)

                with rep_page.expect_download(timeout=15000) as dl_info:
                    export_btn.click()
                dl = dl_info.value
                dl_path = tmp_dir / "reports-click.xlsx"
                dl.save_as(str(dl_path))
                dl_bytes = dl_path.read_bytes()
                assert dl_bytes[:4] == b"PK\x03\x04" and len(dl_bytes) > 1000, "Downloaded XLSX invalid"
                rep_page.wait_for_timeout(300)

                all_rep_transfers = materialize_transfers(rep_raw, dist_assets_dir)
                click_delta = all_rep_transfers[pre_click_len:]
                post_click_excel = [t for t in click_delta if "vendor-exceljs" in t.filename]
                post_click_apex = [t for t in all_rep_transfers if "vendor-apexcharts" in t.filename]
                assert len(post_click_excel) == 1, (
                    f"Expected vendor-exceljs to load once upon Export XLSX click, got {post_click_excel}"
                )
                assert len(post_click_apex) == 0, f"Unexpected vendor-apexcharts on /reports: {post_click_apex}"
                summaries.append(summarize_transfers("/reports (click Export XLSX)", click_delta))
                print(
                    f"PASS [S2a.3]: /reports Export XLSX loaded {post_click_excel[0].filename} "
                    f"({post_click_excel[0].transfer_bytes / 1000:.2f} kB) ONLY upon click.",
                    flush=True,
                )
            finally:
                rep_ctx.close()

            # Hover/Focus Prefetch Proof (S2e): /dashboard initial load has 0 apexcharts bytes,
            # hovering "Live Monitoring" nav link triggers idle-time prefetch of vendor-apexcharts!
            pref_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, storage_state=auth_state)
            try:
                pref_page = pref_ctx.new_page()
                pref_raw: list[Response] = []
                attach_js_recorder(pref_page, pref_raw, preview_origin)
                pref_page.goto(f"{preview_origin}/dashboard", wait_until="domcontentloaded")
                pref_page.locator("svg.recharts-surface").first.wait_for(state="visible", timeout=15000)
                pref_page.wait_for_timeout(800)
                initial_pref_transfers = materialize_transfers(pref_raw, dist_assets_dir)
                initial_apex_bytes = sum(
                    t.transfer_bytes for t in initial_pref_transfers if "vendor-apexcharts" in t.filename
                )
                assert initial_apex_bytes == 0, f"Expected 0 vendor-apexcharts bytes on /dashboard, got {initial_apex_bytes}"

                live_nav_link = pref_page.locator('aside a[href="/live-monitoring"]').first
                live_nav_link.wait_for(state="visible", timeout=10000)
                live_nav_link.hover()

                pref_deadline = time.monotonic() + 6.0
                while time.monotonic() < pref_deadline:
                    if any("vendor-apexcharts" in extract_js_filename(r.url) for r in pref_raw):
                        pref_page.wait_for_timeout(350)
                        break
                    pref_page.wait_for_timeout(150)

                after_hover_transfers = materialize_transfers(pref_raw, dist_assets_dir)
                hovered_apex = [t for t in after_hover_transfers if "vendor-apexcharts" in t.filename]
                assert len(hovered_apex) == 1, (
                    f"Expected idle prefetch of vendor-apexcharts after hovering Live Monitoring link, got {hovered_apex}"
                )
                print(
                    "PASS [S2e]: /dashboard transferred 0 bytes of vendor-apexcharts on load, then idle-prefetched "
                    f"{hovered_apex[0].filename} ONLY after hovering the Live Monitoring nav link.",
                    flush=True,
                )
            finally:
                pref_ctx.close()

            # ── PART 2A: vite:preloadError ONE-SHOT RELOAD GUARD (S2b) ──
            guard_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, storage_state=auth_state)
            try:
                guard_page = guard_ctx.new_page()
                doc_loads = 0

                def on_doc_request(req) -> None:
                    nonlocal doc_loads
                    if req.frame == guard_page.main_frame and req.resource_type == "document" and "/live-monitoring" in req.url:
                        doc_loads += 1

                guard_page.on("request", on_doc_request)
                guard_page.route("**/*vendor-apexcharts*.js", lambda route: route.abort())

                guard_page.goto(f"{preview_origin}/live-monitoring", wait_until="domcontentloaded")
                reload_deadline = time.monotonic() + 20.0
                while doc_loads < 2 and time.monotonic() < reload_deadline:
                    guard_page.wait_for_timeout(200)
                guard_page.get_by_test_id("chunk-error-boundary").wait_for(state="visible", timeout=30000)
                guard_page.wait_for_timeout(1200)

                guard_flag = guard_page.evaluate(
                    "() => window.sessionStorage.getItem('floodpred_vite_preload_reloaded')"
                )
                nav_type = guard_page.evaluate(
                    "() => window.performance.getEntriesByType('navigation')[0]?.type || ''"
                )
                assert guard_flag == "1", f"Expected sessionStorage reload guard '1', got {guard_flag!r}"
                assert nav_type == "reload", f"Expected navigation type 'reload', got {nav_type!r}"
                assert doc_loads == 2, (
                    f"Expected initial document load + exactly 1 auto-reload (2 document requests total), got {doc_loads}"
                )
                print(
                    f"PASS [S2b Preload Guard]: vite:preloadError reloaded exactly once (navigations={doc_loads}, "
                    f"floodpred_vite_preload_reloaded={guard_flag!r}) and settled on ChunkErrorBoundary without looping.",
                    flush=True,
                )
            finally:
                guard_ctx.close()

            # ── PART 2B: ChunkErrorBoundary FALLBACK + NAVIGATION + RETRY RECOVERY (S2b) ──
            retry_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, storage_state=auth_state)
            retry_ctx.add_init_script(
                """
                window.__DISABLE_PRELOAD_RELOAD__ = true;
                window.__unhandledRejections = [];
                window.addEventListener('unhandledrejection', (e) => {
                  window.__unhandledRejections.push(String(e.reason));
                });
                """
            )
            try:
                retry_page = retry_ctx.new_page()
                retry_page.route("**/*vendor-apexcharts*.js", lambda route: route.abort())

                retry_page.goto(f"{preview_origin}/live-monitoring", wait_until="domcontentloaded")
                retry_page.get_by_text("Real-Time Disaster Monitoring Dashboard").wait_for(state="visible", timeout=15000)
                retry_page.get_by_test_id("chunk-error-boundary").wait_for(state="visible", timeout=15000)
                retry_btn = retry_page.get_by_test_id("chunk-retry-button")
                retry_btn.wait_for(state="visible", timeout=10000)
                assert retry_page.locator(".apexcharts-canvas").count() == 0, (
                    "Expected 0 ApexCharts rendered while vendor-apexcharts is aborted"
                )

                # Verify Navbar & Sidebar navigation still work cleanly!
                retry_page.locator('aside a[href="/dashboard"]').first.click()
                retry_page.wait_for_url("**/dashboard", timeout=10000)
                retry_page.locator("svg.recharts-surface").first.wait_for(state="visible", timeout=15000)

                # Navigate back to /live-monitoring, unroute *vendor-apexcharts*.js, and click Retry!
                retry_page.locator('aside a[href="/live-monitoring"]').first.click()
                retry_page.wait_for_url("**/live-monitoring", timeout=10000)
                retry_page.get_by_test_id("chunk-retry-button").wait_for(state="visible", timeout=15000)

                retry_page.unroute("**/*vendor-apexcharts*.js")
                retry_page.get_by_test_id("chunk-retry-button").click()

                retry_page.locator(".apexcharts-canvas").first.wait_for(state="visible", timeout=15000)
                retry_page.get_by_role("heading", name="Rainfall Trend", exact=True).wait_for(
                    state="visible", timeout=10000
                )
                assert retry_page.get_by_test_id("chunk-error-boundary").count() == 0, (
                    "Expected ChunkErrorBoundary fallback to disappear after successful Retry"
                )
                rendered_charts = retry_page.locator(".apexcharts-canvas").count()
                assert rendered_charts >= 6, f"Expected all 6 ApexCharts canvases after Retry, got {rendered_charts}"
                print(
                    "PASS [S2b ApexCharts Fault & Retry]: Aborted *vendor-apexcharts*.js -> ChunkErrorBoundary + "
                    "Retry rendered while /dashboard navigation worked -> unrouted & clicked Retry -> "
                    f"rendered {rendered_charts} ApexCharts cleanly.",
                    flush=True,
                )
            finally:
                retry_ctx.close()

            # ── PART 2C: vendor-exceljs ABORT -> ERROR TOAST + 0 UNHANDLED REJECTIONS -> RETRY XLSX (S2b) ──
            xls_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, storage_state=auth_state)
            xls_ctx.add_init_script(
                """
                window.__DISABLE_PRELOAD_RELOAD__ = true;
                window.__unhandledRejections = [];
                window.addEventListener('unhandledrejection', (e) => {
                  window.__unhandledRejections.push(String(e.reason));
                });
                """
            )
            try:
                xls_page = xls_ctx.new_page()
                xls_page_errors: list[str] = []
                xls_page.on("pageerror", lambda exc: xls_page_errors.append(str(exc)))

                xls_page.goto(f"{preview_origin}/reports", wait_until="domcontentloaded")
                xlsx_btn = xls_page.get_by_role("button", name="Export XLSX")
                xlsx_btn.wait_for(state="visible", timeout=15000)

                xls_page.route("**/*vendor-exceljs*.js", lambda route: route.abort())
                xlsx_btn.click()

                err_toast = xls_page.locator('[data-testid="toast-item"][data-toast-type="error"]')
                err_toast.wait_for(state="visible", timeout=10000)
                toast_text = err_toast.inner_text()
                assert "Excel" in toast_text or "export" in toast_text.lower(), (
                    f"Expected descriptive Excel export error toast, got: {toast_text!r}"
                )
                xls_page.wait_for_timeout(500)

                unhandled = xls_page.evaluate("() => window.__unhandledRejections")
                assert unhandled == [], f"Expected 0 unhandledrejection events on Excel chunk abort, got {unhandled}"
                assert xls_page_errors == [], f"Expected 0 pageerrors on Excel chunk abort, got {xls_page_errors}"

                # Unroute *vendor-exceljs*.js and click Export XLSX again -> assert valid .xlsx download!
                xls_page.unroute("**/*vendor-exceljs*.js")
                with xls_page.expect_download(timeout=15000) as recovered_dl_info:
                    xlsx_btn.click()
                recovered_dl = recovered_dl_info.value
                recovered_xlsx = tmp_dir / "recovered.xlsx"
                recovered_dl.save_as(str(recovered_xlsx))
                raw_xlsx = recovered_xlsx.read_bytes()
                assert raw_xlsx[:4] == b"PK\x03\x04" and len(raw_xlsx) > 1000, (
                    "Recovered XLSX download is not a valid OOXML zip archive"
                )

                unhandled_after = xls_page.evaluate("() => window.__unhandledRejections")
                assert unhandled_after == [], f"Unexpected unhandledrejection after recovery: {unhandled_after}"
                print(
                    f"PASS [S2b ExcelJS Fault & Recovery]: Aborted *vendor-exceljs*.js -> error toast ({toast_text!r}) "
                    "with 0 unhandled rejections -> unrouted & retried -> downloaded valid .xlsx "
                    f"({len(raw_xlsx)} bytes).",
                    flush=True,
                )
            finally:
                xls_ctx.close()

            browser.close()

        md_table = format_markdown_table(summaries)
        print("\n[lazy_chunks_smoke] Per-Route JS Network Table:\n" + md_table + "\n", flush=True)

        if args.json_out:
            out_path = Path(args.json_out).resolve()
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_text(
                json.dumps(
                    {
                        "indexHtmlPreloads": preloads,
                        "routes": [
                            {
                                "route": s.route_label,
                                "jsRequestsCount": s.js_count,
                                "jsChunkFilenames": s.chunk_filenames,
                                "totalTransferredBytes": s.total_transfer_bytes,
                                "totalTransferredKb": round(s.total_transfer_bytes / 1000.0, 2),
                            }
                            for s in summaries
                        ],
                        "markdownTable": md_table,
                    },
                    indent=2,
                )
                + "\n",
                encoding="utf-8",
            )

        print("ALL S2 LAZY CHUNK NETWORK, PRELOAD GUARD, AND FAULT-INJECTION CHECKS PASSED.", flush=True)
        return 0
    finally:
        stop_process_tree(preview_proc)
        stop_process_tree(uvicorn_proc)
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
