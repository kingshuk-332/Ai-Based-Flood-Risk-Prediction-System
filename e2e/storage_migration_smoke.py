"""Playwright Chromium smoke suite for R2-fe:
1. floodguard_auth present alone -> migrated to floodpred_auth AND floodguard_auth deleted
2. Both floodguard_auth and floodpred_auth present -> floodpred_auth wins (floodguard_auth removed)
3. Malformed JSON in floodguard_auth / floodpred_auth -> ignored cleanly, zero pageerror/crash, user logged out
4. Clicking/calling logout removes BOTH floodpred_auth and floodguard_auth
5. Axios request interceptor sends Bearer token from floodpred_auth, and 401 clears floodpred_auth & floodguard_auth
6. Opt-in VITE_AUTH_COOKIE_MODE=true stores profile without token, sends X-CSRF-Token on POST, and calls POST /api/auth/logout
"""
from __future__ import annotations

import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

from playwright.sync_api import Browser, Route, sync_playwright

REPO_ROOT = Path(__file__).resolve().parent.parent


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


def wait_for_http(url: str, timeout_s: float = 30.0) -> None:
    deadline = time.monotonic() + timeout_s
    last_err: Exception | None = None
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2.0) as resp:
                if resp.status < 500:
                    return
        except (urllib.error.URLError, OSError) as exc:
            last_err = exc
        time.sleep(0.25)
    raise RuntimeError(f"Timed out waiting for {url}: {last_err}")


def build_bundle(out_dir: Path, extra_env: dict[str, str]) -> None:
    env = os.environ.copy()
    env.update(extra_env)
    res = subprocess.run(
        [npx_executable(), "vite", "build", "--outDir", str(out_dir)],
        cwd=str(REPO_ROOT),
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    if res.returncode != 0:
        raise RuntimeError(f"vite build failed:\nSTDOUT:\n{res.stdout}\nSTDERR:\n{res.stderr}")


def start_preview(out_dir: Path, port: int) -> subprocess.Popen[bytes]:
    proc = subprocess.Popen(
        [
            npx_executable(),
            "vite",
            "preview",
            "--host",
            "127.0.0.1",
            "--port",
            str(port),
            "--strictPort",
            "--outDir",
            str(out_dir),
        ],
        cwd=str(REPO_ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    wait_for_http(f"http://127.0.0.1:{port}/login")
    return proc


def attach_mock_api(
    context,
    *,
    return_401_on_protected: list[bool],
    seen_auth_headers: list[str],
    seen_csrf_posts: list[tuple[str, str | None, str | None]],
) -> None:
    def handle_api(route: Route) -> None:
        req = route.request
        url = req.url
        method = req.method.upper()
        headers = {k.lower(): v for k, v in req.headers.items()}
        auth_hdr = headers.get("authorization")
        csrf_hdr = headers.get("x-csrf-token")

        if auth_hdr:
            seen_auth_headers.append(auth_hdr)
        if method in {"POST", "PUT", "PATCH", "DELETE"}:
            seen_csrf_posts.append((url, csrf_hdr, auth_hdr))

        if "/api/auth/login" in url and method == "POST":
            route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps(
                    {
                        "token": "jwt-from-login-should-not-persist-in-cookie-mode",
                        "user": {
                            "id": 7,
                            "username": "cookie_operator",
                            "email": "operator@assam.gov.in",
                            "role": "user",
                            "full_name": "Assam Operator",
                        },
                    }
                ),
            )
            return

        if "/api/auth/logout" in url and method == "POST":
            route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps({"message": "Logged out"}),
            )
            return

        if return_401_on_protected[0]:
            route.fulfill(
                status=401,
                content_type="application/json",
                body=json.dumps({"detail": "Token has expired"}),
            )
            return

        if "/api/predict" in url and method == "POST":
            route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps(
                    {
                        "floodProbability": 48.5,
                        "rawModelProbability": 14.2,
                        "calibratedScore": 48.5,
                        "mlFactor": 0.42,
                        "physicalFactor": 0.54,
                        "riskCategory": "high",
                        "recommendation": "Monitor embankments closely.",
                        "modelStatus": "EXPERIMENTAL",
                        "isMock": False,
                        "inputQuality": "approximated",
                        "warnings": [],
                    }
                ),
            )
            return

        if "/api/districts" in url or "/api/alerts" in url or "/api/news" in url:
            route.fulfill(status=200, content_type="application/json", body="[]")
            return

        if "/api/overview" in url:
            route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps(
                    {
                        "monitoredDistricts": 33,
                        "highRiskDistricts": 4,
                        "activeAlerts": 2,
                        "reliefCamps": 18,
                    }
                ),
            )
            return

        if "/api/metrics/top" in url:
            route.fulfill(status=200, content_type="application/json", body="[]")
            return

        if "/api/charts" in url:
            route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps(
                    {
                        "rainfallTrend": [],
                        "riverLevelTrend": [],
                        "floodProbabilityTrend": [],
                        "monthlyFloodHistory": [],
                    }
                ),
            )
            return

        route.fulfill(status=200, content_type="application/json", body="{}")

    context.route("**/api/**", handle_api)


def run_bearer_migration_cases(browser: Browser, base_url: str) -> None:
    # ── Case 1: floodguard_auth present alone -> migrated to floodpred_auth & floodguard_auth deleted ──
    ctx1 = browser.new_context(viewport={"width": 1280, "height": 800})
    errors1: list[str] = []
    seen_auth1: list[str] = []
    attach_mock_api(ctx1, return_401_on_protected=[False], seen_auth_headers=seen_auth1, seen_csrf_posts=[])
    page1 = ctx1.new_page()
    page1.on("pageerror", lambda exc: errors1.append(str(exc)))

    page1.goto(f"{base_url}/login", wait_until="domcontentloaded")
    page1.get_by_text("FloodPred Sign In").wait_for(state="visible", timeout=10000)
    legacy_payload = {
        "token": "tok-legacy-case1",
        "user": {
            "id": 2,
            "username": "legacy_responder",
            "email": "legacy@assam.gov.in",
            "role": "user",
        },
    }
    page1.evaluate(
        "(payload) => { localStorage.clear(); localStorage.setItem('floodguard_auth', JSON.stringify(payload)); }",
        legacy_payload,
    )
    page1.goto(f"{base_url}/dashboard", wait_until="domcontentloaded")
    page1.get_by_text("legacy_responder").first.wait_for(state="visible", timeout=10000)
    assert "/dashboard" in page1.url, f"Case 1 expected /dashboard, got {page1.url}"
    state1 = page1.evaluate(
        "() => ({ pred: localStorage.getItem('floodpred_auth'), guard: localStorage.getItem('floodguard_auth') })"
    )
    assert state1["guard"] is None, f"Case 1 expected floodguard_auth deleted, got {state1['guard']}"
    assert state1["pred"] is not None, "Case 1 expected floodpred_auth populated"
    assert json.loads(state1["pred"]) == legacy_payload
    assert errors1 == [], f"Case 1 unexpected pageerrors: {errors1}"
    ctx1.close()
    print("PASS [Case 1]: floodguard_auth migrated to floodpred_auth and floodguard_auth deleted.")

    # ── Case 2: Both floodguard_auth and floodpred_auth present -> floodpred_auth wins & floodguard_auth removed ──
    ctx2 = browser.new_context(viewport={"width": 1280, "height": 800})
    errors2: list[str] = []
    seen_auth2: list[str] = []
    attach_mock_api(ctx2, return_401_on_protected=[False], seen_auth_headers=seen_auth2, seen_csrf_posts=[])
    page2 = ctx2.new_page()
    page2.on("pageerror", lambda exc: errors2.append(str(exc)))

    page2.goto(f"{base_url}/login", wait_until="domcontentloaded")
    page2.get_by_text("FloodPred Sign In").wait_for(state="visible", timeout=10000)
    stale_guard = {
        "token": "tok-stale-guard",
        "user": {"id": 9, "username": "stale_user", "email": "stale@assam.gov.in", "role": "user"},
    }
    winner_pred = {
        "token": "tok-winner-pred",
        "user": {"id": 1, "username": "winner_user", "email": "winner@assam.gov.in", "role": "user"},
    }
    page2.evaluate(
        "([guardVal, predVal]) => { localStorage.clear(); localStorage.setItem('floodguard_auth', JSON.stringify(guardVal)); localStorage.setItem('floodpred_auth', JSON.stringify(predVal)); }",
        [stale_guard, winner_pred],
    )
    page2.goto(f"{base_url}/dashboard", wait_until="domcontentloaded")
    assert "/dashboard" in page2.url, f"Case 2 expected /dashboard, got {page2.url}"
    page2.get_by_text("winner_user").first.wait_for(state="visible", timeout=10000)
    page2.wait_for_function("() => localStorage.getItem('floodguard_auth') === null", timeout=5000)
    state2 = page2.evaluate(
        "() => ({ pred: localStorage.getItem('floodpred_auth'), guard: localStorage.getItem('floodguard_auth') })"
    )
    assert state2["guard"] is None, f"Case 2 expected floodguard_auth removed, got {state2['guard']}"
    assert json.loads(state2["pred"]) == winner_pred
    assert "Bearer tok-winner-pred" in seen_auth2
    assert "Bearer tok-stale-guard" not in seen_auth2
    assert errors2 == [], f"Case 2 unexpected pageerrors: {errors2}"
    ctx2.close()
    print("PASS [Case 2]: floodpred_auth won over floodguard_auth and removed floodguard_auth.")

    # ── Case 3: Malformed JSON in floodguard_auth / floodpred_auth -> ignored cleanly, zero pageerror, logged out ──
    for sublabel, key_name, bad_value in [
        ("3a-malformed-guard", "floodguard_auth", "{corrupt-json"),
        ("3b-malformed-pred", "floodpred_auth", "{not:valid:json"),
        ("3c-incomplete-object", "floodpred_auth", '{"unexpected": 123}'),
    ]:
        ctx3 = browser.new_context(viewport={"width": 1280, "height": 800})
        errors3: list[str] = []
        attach_mock_api(ctx3, return_401_on_protected=[False], seen_auth_headers=[], seen_csrf_posts=[])
        page3 = ctx3.new_page()
        page3.on("pageerror", lambda exc: errors3.append(str(exc)))

        page3.goto(f"{base_url}/login", wait_until="domcontentloaded")
        page3.get_by_text("FloodPred Sign In").wait_for(state="visible", timeout=10000)
        page3.evaluate(
            "([k, v]) => { localStorage.clear(); localStorage.setItem(k, v); }",
            [key_name, bad_value],
        )
        page3.goto(f"{base_url}/dashboard", wait_until="domcontentloaded")
        page3.wait_for_url("**/login**", timeout=10000)
        page3.get_by_text("FloodPred Sign In").wait_for(state="visible", timeout=10000)
        assert "/login" in page3.url, f"Case {sublabel} expected redirect to /login, got {page3.url}"
        assert errors3 == [], f"Case {sublabel} had pageerror(s): {errors3}"
        state3 = page3.evaluate(
            "() => ({ pred: localStorage.getItem('floodpred_auth'), guard: localStorage.getItem('floodguard_auth') })"
        )
        assert state3["pred"] is None and state3["guard"] is None, f"Case {sublabel} left dirty keys: {state3}"
        ctx3.close()
    print("PASS [Case 3]: Malformed JSON in floodguard_auth / floodpred_auth ignored cleanly, 0 pageerrors, user logged out.")

    # ── Case 4: Clicking logout removes BOTH floodpred_auth and floodguard_auth ──
    ctx4 = browser.new_context(viewport={"width": 1280, "height": 800})
    errors4: list[str] = []
    attach_mock_api(ctx4, return_401_on_protected=[False], seen_auth_headers=[], seen_csrf_posts=[])
    page4 = ctx4.new_page()
    page4.on("pageerror", lambda exc: errors4.append(str(exc)))

    page4.goto(f"{base_url}/login", wait_until="domcontentloaded")
    page4.get_by_text("FloodPred Sign In").wait_for(state="visible", timeout=10000)
    auth4 = {
        "token": "tok-logout-case4",
        "user": {"id": 4, "username": "responder_four", "email": "logout@assam.gov.in", "role": "user"},
    }
    page4.evaluate(
        "(payload) => { localStorage.clear(); localStorage.setItem('floodpred_auth', JSON.stringify(payload)); }",
        auth4,
    )
    page4.goto(f"{base_url}/dashboard", wait_until="domcontentloaded")
    page4.get_by_role("button", name="responder_four").wait_for(state="visible", timeout=10000)
    # Re-plant a lingering floodguard_auth key right before clicking Logout to prove logout removes BOTH keys
    page4.evaluate("() => { localStorage.setItem('floodguard_auth', '{\"token\":\"lingering\"}'); }")
    page4.get_by_role("button", name="responder_four").click()
    page4.locator("header").get_by_role("button", name="Logout", exact=True).click()
    page4.wait_for_url("**/login**", timeout=5000)
    state4 = page4.evaluate(
        "() => ({ pred: localStorage.getItem('floodpred_auth'), guard: localStorage.getItem('floodguard_auth') })"
    )
    assert state4["pred"] is None and state4["guard"] is None, f"Case 4 expected both keys removed, got {state4}"
    assert errors4 == [], f"Case 4 unexpected pageerrors: {errors4}"
    ctx4.close()
    print("PASS [Case 4]: Clicking Logout removed BOTH floodpred_auth and floodguard_auth.")

    # ── Case 5: Axios sends Bearer token from floodpred_auth, and 401 clears floodpred_auth & floodguard_auth ──
    ctx5 = browser.new_context(viewport={"width": 1280, "height": 800})
    errors5: list[str] = []
    seen_auth5: list[str] = []
    trigger_401 = [False]
    attach_mock_api(ctx5, return_401_on_protected=trigger_401, seen_auth_headers=seen_auth5, seen_csrf_posts=[])
    page5 = ctx5.new_page()
    page5.on("pageerror", lambda exc: errors5.append(str(exc)))

    page5.goto(f"{base_url}/login", wait_until="domcontentloaded")
    page5.get_by_text("FloodPred Sign In").wait_for(state="visible", timeout=10000)
    auth5 = {
        "token": "tok-case5-bearer",
        "user": {"id": 5, "username": "interceptor_user", "email": "int@assam.gov.in", "role": "user"},
    }
    page5.evaluate(
        "(payload) => { localStorage.clear(); localStorage.setItem('floodpred_auth', JSON.stringify(payload)); }",
        auth5,
    )
    page5.goto(f"{base_url}/dashboard", wait_until="domcontentloaded")
    page5.get_by_text("interceptor_user").first.wait_for(state="visible", timeout=10000)
    deadline5 = time.monotonic() + 5.0
    while "Bearer tok-case5-bearer" not in seen_auth5 and time.monotonic() < deadline5:
        time.sleep(0.1)
    assert "Bearer tok-case5-bearer" in seen_auth5, f"Case 5 expected Bearer header, saw {seen_auth5}"

    # Plant floodguard_auth too, flip mock backend to return 401, and navigate to /alerts to trigger Axios GET /api/alerts -> 401
    page5.evaluate("() => { localStorage.setItem('floodguard_auth', '{\"token\":\"old\"}'); }")
    trigger_401[0] = True
    page5.goto(f"{base_url}/alerts", wait_until="domcontentloaded")
    page5.wait_for_url("**/login?sessionExpired=1", timeout=10000)
    page5.get_by_text("FloodPred Sign In").wait_for(state="visible", timeout=10000)
    state5 = page5.evaluate(
        "() => ({ pred: localStorage.getItem('floodpred_auth'), guard: localStorage.getItem('floodguard_auth') })"
    )
    assert state5["pred"] is None and state5["guard"] is None, f"Case 5 expected 401 to clear storage, got {state5}"
    assert errors5 == [], f"Case 5 unexpected pageerrors: {errors5}"
    ctx5.close()
    print("PASS [Case 5]: Axios sent Bearer token from floodpred_auth and cleared storage on 401.")


def run_cookie_mode_case(browser: Browser, cookie_base_url: str) -> None:
    ctx = browser.new_context(viewport={"width": 1280, "height": 800})
    errors: list[str] = []
    seen_auth: list[str] = []
    seen_csrf_posts: list[tuple[str, str | None, str | None]] = []
    attach_mock_api(
        ctx,
        return_401_on_protected=[False],
        seen_auth_headers=seen_auth,
        seen_csrf_posts=seen_csrf_posts,
    )
    ctx.add_cookies(
        [
            {
                "name": "floodpred_csrf",
                "value": "csrf-double-submit-xyz",
                "url": cookie_base_url,
                "httpOnly": False,
                "sameSite": "Lax",
            }
        ]
    )
    page = ctx.new_page()
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    page.goto(f"{cookie_base_url}/login", wait_until="domcontentloaded")
    page.get_by_text("FloodPred Sign In").wait_for(state="visible", timeout=10000)
    page.get_by_placeholder("admin").fill("cookie_operator")
    page.get_by_placeholder("••••••••").fill("StrongPass!123")
    page.locator('form button[type="submit"]').click()
    page.wait_for_url("**/dashboard", timeout=10000)
    page.get_by_role("button", name="cookie_operator").wait_for(state="visible", timeout=10000)

    raw_stored = page.evaluate("() => localStorage.getItem('floodpred_auth')")
    assert raw_stored is not None, "Cookie mode expected non-secret profile in floodpred_auth"
    stored_obj = json.loads(raw_stored)
    assert "token" not in stored_obj, f"Cookie mode MUST NOT persist token in localStorage: {stored_obj}"
    assert stored_obj == {
        "user": {
            "username": "cookie_operator",
            "email": "operator@assam.gov.in",
            "role": "user",
            "full_name": "Assam Operator",
        }
    }
    assert seen_auth == [], f"Cookie mode MUST NOT send Authorization Bearer header, saw {seen_auth}"

    # Trigger state-changing POST /api/predict and verify X-CSRF-Token header
    page.goto(f"{cookie_base_url}/predictions", wait_until="domcontentloaded")
    page.get_by_role("button", name="Compute Risk Prediction").wait_for(state="visible", timeout=10000)
    page.get_by_role("button", name="Compute Risk Prediction").click()
    page.get_by_text("AI Recommendation").wait_for(state="visible", timeout=10000)
    predict_posts = [entry for entry in seen_csrf_posts if "/api/predict" in entry[0]]
    assert len(predict_posts) == 1, f"Expected 1 POST /api/predict, saw {seen_csrf_posts}"
    assert predict_posts[0][1] == "csrf-double-submit-xyz", f"Expected X-CSRF-Token header, got {predict_posts[0]}"
    assert predict_posts[0][2] is None, f"Expected no Authorization header in cookie mode, got {predict_posts[0]}"

    # Trigger Logout -> verify POST /api/auth/logout called with X-CSRF-Token and localStorage cleared
    page.get_by_role("button", name="cookie_operator").click()
    page.locator("header").get_by_role("button", name="Logout", exact=True).click()
    page.wait_for_url("**/login**", timeout=5000)
    logout_deadline = time.monotonic() + 3.0
    while (
        not any("/api/auth/logout" in entry[0] for entry in seen_csrf_posts)
        and time.monotonic() < logout_deadline
    ):
        page.wait_for_timeout(50)
    logout_posts = [entry for entry in seen_csrf_posts if "/api/auth/logout" in entry[0]]
    assert len(logout_posts) == 1, f"Expected POST /api/auth/logout on cookie logout, saw {seen_csrf_posts}"
    assert logout_posts[0][1] == "csrf-double-submit-xyz"
    assert page.evaluate("() => localStorage.getItem('floodpred_auth')") is None
    assert errors == [], f"Cookie mode unexpected pageerrors: {errors}"
    ctx.close()
    print("PASS [Case 6]: VITE_AUTH_COOKIE_MODE=true omitted token from localStorage, sent X-CSRF-Token on POST, and called POST /api/auth/logout.")


def main() -> int:
    tmp_root = Path(tempfile.mkdtemp(prefix="floodpred-r2-fe-"))
    bearer_dist = tmp_root / "dist-bearer"
    cookie_dist = tmp_root / "dist-cookie"
    bearer_proc: subprocess.Popen[bytes] | None = None
    cookie_proc: subprocess.Popen[bytes] | None = None

    try:
        print("[storage_migration_smoke] Building Bearer-mode and Cookie-mode bundles...")
        build_bundle(bearer_dist, {"VITE_USE_BACKEND": "true", "VITE_AUTH_COOKIE_MODE": "false"})
        build_bundle(cookie_dist, {"VITE_USE_BACKEND": "true", "VITE_AUTH_COOKIE_MODE": "true"})

        bearer_port = find_free_port()
        cookie_port = find_free_port()
        bearer_proc = start_preview(bearer_dist, bearer_port)
        cookie_proc = start_preview(cookie_dist, cookie_port)

        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            try:
                run_bearer_migration_cases(browser, f"http://127.0.0.1:{bearer_port}")
                run_cookie_mode_case(browser, f"http://127.0.0.1:{cookie_port}")
            finally:
                browser.close()

        print("ALL STORAGE MIGRATION & COOKIE-MODE FRONTEND SMOKE TESTS PASSED (6/6).")
        return 0
    finally:
        stop_process_tree(bearer_proc)
        stop_process_tree(cookie_proc)
        shutil.rmtree(tmp_root, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
