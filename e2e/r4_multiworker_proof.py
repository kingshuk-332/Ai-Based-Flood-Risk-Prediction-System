"""Real 3-worker OS multi-process rate-limiter proof for R4.

Proves that across ``uvicorn backend.main:app --workers 3`` (3 separate OS processes):
1. ``RATE_LIMIT_BACKEND=redis`` enforces the exact global limit (6 x HTTP 401, 14 x HTTP 429)
   under a 20-connection concurrent burst with ``Connection: close``.
2. ``RATE_LIMIT_BACKEND=memory`` over-admits across separate OS worker processes (> 6 x HTTP 401,
   up to 3 * 6 = 18 x HTTP 401) because each worker holds isolated in-memory state.

Also writes the verbatim execution log to ``docs/verification/r4_multiworker_proof.txt``.
"""
from __future__ import annotations

from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import http.client
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

PROOF_LOG_PATH = PROJECT_ROOT / "docs" / "verification" / "r4_multiworker_proof.txt"
TOTAL_BURST_REQUESTS = 20
EXPECTED_LOGIN_MAX = 6


def _run_tcp_fake_redis_server(port: int) -> None:
    """Entry point for standalone TCP RESP server child process."""
    import fakeredis

    server = fakeredis.TcpFakeServer(("127.0.0.1", port))
    server.daemon_threads = True
    server.serve_forever()


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _kill_process_tree(proc: subprocess.Popen[Any] | None) -> None:
    if proc is None or proc.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(
            ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
            capture_output=True,
            check=False,
        )
    else:
        proc.terminate()
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        proc.kill()


def _seed_temp_sqlite_db(db_file: Path) -> str:
    import anyio
    from sqlalchemy import text
    from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

    from backend.auth import hash_password
    from backend.database import Base, run_startup_migrations_conn
    import backend.models as _models
    from backend.models.user import User

    _ = _models
    db_url = f"sqlite+aiosqlite:///{db_file.as_posix()}"

    async def _setup() -> None:
        eng = create_async_engine(db_url, connect_args={"check_same_thread": False})
        try:
            async with eng.begin() as conn:
                await conn.execute(text("PRAGMA journal_mode=WAL"))
                await conn.run_sync(Base.metadata.create_all)
                await run_startup_migrations_conn(conn)

            factory = async_sessionmaker(eng, class_=AsyncSession, expire_on_commit=False)
            async with factory() as session:
                session.add(
                    User(
                        username="admin",
                        email="admin@floodpred.assam.gov.in",
                        hashed_password=hash_password("CorrectAdminPass!123"),
                        role="admin",
                    )
                )
                await session.commit()
        finally:
            await eng.dispose()

    anyio.run(_setup)
    return db_url


def _start_redis_endpoint(log: list[str]) -> tuple[str, subprocess.Popen[Any] | None, str]:
    """Detect native redis-server / Docker, or launch standalone TCP RESP server process."""
    import redis

    def _emit(line: str) -> None:
        print(line, flush=True)
        log.append(line)

    native_bin = shutil.which("redis-server")
    docker_bin = shutil.which("docker")
    wsl_bin = shutil.which("wsl") if os.name == "nt" else None

    _emit("── Redis Runtime Environment Probe ──")
    _emit(f"  native redis-server on PATH : {native_bin or 'NOT FOUND'}")

    wsl_redis = False
    if wsl_bin and not native_bin:
        try:
            wsl_probe = subprocess.run(
                [wsl_bin, "--", "which", "redis-server"],
                capture_output=True,
                text=True,
                timeout=4,
                check=False,
            )
            wsl_redis = wsl_probe.returncode == 0 and bool(wsl_probe.stdout.strip())
        except (OSError, subprocess.TimeoutExpired):
            wsl_redis = False
    if os.name == "nt":
        _emit(f"  WSL redis-server available  : {'YES' if wsl_redis else 'NO (not installed in WSL)'}")

    docker_running = False
    if docker_bin:
        try:
            probe = subprocess.run(
                [docker_bin, "info"],
                capture_output=True,
                text=True,
                timeout=5,
                check=False,
            )
            docker_running = probe.returncode == 0
        except (OSError, subprocess.TimeoutExpired):
            docker_running = False
    _emit(f"  docker daemon available     : {'YES' if docker_running else 'NO (docker not installed/running)'}")
    _emit("  local Docker Compose cmd    : docker compose up -d redis  (uses redis:7-alpine in docker-compose.yml)")

    port = _find_free_port()
    redis_url = f"redis://127.0.0.1:{port}/0"

    if native_bin:
        proc = subprocess.Popen(
            [native_bin, "--bind", "127.0.0.1", "--port", str(port), "--save", "", "--appendonly", "no"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        mode_desc = f"native redis-server subprocess (PID {proc.pid}) on 127.0.0.1:{port}"
    else:
        proc = subprocess.Popen(
            [sys.executable, str(Path(__file__).resolve()), "--run-tcp-fake-redis", str(port)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        mode_desc = (
            f"standalone Python fakeredis.TcpFakeServer TCP RESP server process "
            f"(PID {proc.pid}) on 127.0.0.1:{port} (real Redis wire protocol + Lua EVAL over TCP sockets)"
        )

    client = redis.Redis.from_url(redis_url, socket_timeout=1.0, socket_connect_timeout=1.0)
    deadline = time.monotonic() + 10.0
    while time.monotonic() < deadline:
        try:
            if client.ping():
                break
        except Exception:
            time.sleep(0.05)
    else:
        _kill_process_tree(proc)
        raise RuntimeError(f"Redis endpoint failed to start at {redis_url}")

    _emit(f"  active Redis RESP server    : {mode_desc}")
    _emit("")
    return redis_url, proc, mode_desc


def _run_uvicorn_burst(
    *,
    backend_mode: str,
    db_url: str,
    redis_url: str,
    workers: int,
    log: list[str],
) -> dict[str, Any]:
    def _emit(line: str) -> None:
        print(line, flush=True)
        log.append(line)

    app_port = _find_free_port()
    env = os.environ.copy()
    env["DATABASE_URL"] = db_url
    env["RATE_LIMIT_BACKEND"] = backend_mode
    env["REDIS_URL"] = redis_url
    env["ENVIRONMENT"] = "development"

    cmd = [
        sys.executable,
        "-m",
        "uvicorn",
        "backend.main:app",
        "--host",
        "127.0.0.1",
        "--port",
        str(app_port),
        "--workers",
        str(workers),
        "--log-level",
        "info",
    ]

    _emit(f"══ Case: RATE_LIMIT_BACKEND={backend_mode} | uvicorn --workers {workers} (port {app_port}) ══")
    proc = subprocess.Popen(
        cmd,
        cwd=str(PROJECT_ROOT),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
    )

    worker_pids: list[int] = []
    ready_count = 0
    lock = threading.Lock()
    ready_event = threading.Event()
    pid_re = re.compile(r"Started server process \[(\d+)\]")

    def _consume_logs() -> None:
        nonlocal ready_count
        assert proc.stdout is not None
        for raw_line in proc.stdout:
            line = raw_line.strip()
            m = pid_re.search(line)
            if m:
                with lock:
                    worker_pids.append(int(m.group(1)))
            if "Application startup complete." in line:
                with lock:
                    ready_count += 1
                    if ready_count >= workers:
                        ready_event.set()

    reader = threading.Thread(target=_consume_logs, daemon=True)
    reader.start()

    try:
        if not ready_event.wait(timeout=30.0):
            raise RuntimeError(
                f"Timed out waiting for {workers} uvicorn workers to start "
                f"(ready_count={ready_count}, worker_pids={worker_pids})"
            )

        # Confirm /api/health reports expected backend
        conn = http.client.HTTPConnection("127.0.0.1", app_port, timeout=5.0)
        conn.request("GET", "/api/health", headers={"Connection": "close"})
        health_resp = conn.getresponse()
        health_body = json.loads(health_resp.read().decode("utf-8"))
        conn.close()

        _emit(f"  Supervisor PID              : {proc.pid}")
        _emit(f"  Worker OS PIDs ({len(worker_pids)})          : {worker_pids}")
        _emit(f"  GET /api/health             : {json.dumps(health_body)}")

        # Fire 20 simultaneous failed login attempts over fresh TCP sockets (Connection: close)
        barrier = threading.Barrier(TOTAL_BURST_REQUESTS)
        payload_bytes = json.dumps({"username": "admin", "password": "wrong-password-attempt"}).encode("utf-8")

        def _fire_one(idx: int) -> tuple[int, int, str | None]:
            barrier.wait(timeout=10.0)
            c = http.client.HTTPConnection("127.0.0.1", app_port, timeout=15.0)
            try:
                c.request(
                    "POST",
                    "/api/auth/login",
                    body=payload_bytes,
                    headers={
                        "Content-Type": "application/json",
                        "Connection": "close",
                    },
                )
                r = c.getresponse()
                _ = r.read()
                return idx, r.status, r.getheader("Retry-After")
            finally:
                c.close()

        t_start = time.perf_counter()
        with ThreadPoolExecutor(max_workers=TOTAL_BURST_REQUESTS) as pool:
            results = list(pool.map(_fire_one, range(TOTAL_BURST_REQUESTS)))
        elapsed_ms = (time.perf_counter() - t_start) * 1000.0

        counts = Counter(code for _, code, _ in results)
        retry_headers = [ra for _, code, ra in results if code == 429 and ra is not None]
        ordered_statuses = [code for _, code, _ in sorted(results, key=lambda x: x[0])]

        _emit(f"  Burst requests fired        : {TOTAL_BURST_REQUESTS} (fresh TCP sockets, Connection: close)")
        _emit(f"  Burst wall time             : {elapsed_ms:.1f} ms")
        _emit(f"  Per-request HTTP statuses   : {ordered_statuses}")
        _emit(f"  Status summary              : 401={counts.get(401, 0)}, 429={counts.get(429, 0)}, other={dict(counts)}")
        if retry_headers:
            _emit(f"  Sample 429 Retry-After hdrs : {retry_headers[:5]}")
        _emit("")

        return {
            "counts": dict(counts),
            "health": health_body,
            "worker_pids": list(worker_pids),
        }
    finally:
        _kill_process_tree(proc)


def main() -> int:
    if len(sys.argv) == 3 and sys.argv[1] == "--run-tcp-fake-redis":
        _run_tcp_fake_redis_server(int(sys.argv[2]))
        return 0

    log_lines: list[str] = []

    def _emit(line: str) -> None:
        print(line, flush=True)
        log_lines.append(line)

    _emit("========================================================================")
    _emit("R4 Multi-Worker Rate Limiter Proof (uvicorn backend.main:app --workers 3)")
    _emit("========================================================================")
    _emit(f"Python executable : {sys.executable} ({sys.version.split()[0]})")
    _emit(f"Platform          : {sys.platform} ({os.name})")
    _emit(f"Configured limit  : BUCKET_LIMITS['login'] = ({EXPECTED_LOGIN_MAX}, 60)")
    _emit("")

    redis_proc: subprocess.Popen[Any] | None = None
    try:
        with tempfile.TemporaryDirectory(prefix="r4_multiworker_", ignore_cleanup_errors=True) as tmp_dir:
            db_url = _seed_temp_sqlite_db(Path(tmp_dir) / "r4_proof.db")
            redis_url, redis_proc, _ = _start_redis_endpoint(log_lines)

            redis_res = _run_uvicorn_burst(
                backend_mode="redis",
                db_url=db_url,
                redis_url=redis_url,
                workers=3,
                log=log_lines,
            )

            mem_res = _run_uvicorn_burst(
                backend_mode="memory",
                db_url=db_url,
                redis_url=redis_url,
                workers=3,
                log=log_lines,
            )

        redis_401 = redis_res["counts"].get(401, 0)
        redis_429 = redis_res["counts"].get(429, 0)
        mem_401 = mem_res["counts"].get(401, 0)
        mem_429 = mem_res["counts"].get(429, 0)

        assert len(redis_res["worker_pids"]) == 3, f"Expected 3 Redis worker PIDs, got {redis_res['worker_pids']}"
        assert len(mem_res["worker_pids"]) == 3, f"Expected 3 Memory worker PIDs, got {mem_res['worker_pids']}"
        assert redis_res["health"]["rateLimiterBackend"] == "redis"
        assert redis_res["health"]["rateLimiterDegraded"] is False
        assert mem_res["health"]["rateLimiterBackend"] == "memory"

        assert redis_401 == EXPECTED_LOGIN_MAX and redis_429 == (TOTAL_BURST_REQUESTS - EXPECTED_LOGIN_MAX), (
            f"Expected Redis 3-worker burst to yield 401={EXPECTED_LOGIN_MAX}, "
            f"429={TOTAL_BURST_REQUESTS - EXPECTED_LOGIN_MAX}; got {redis_res['counts']}"
        )
        assert mem_401 > EXPECTED_LOGIN_MAX, (
            f"Expected in-memory 3-worker burst to over-admit (> {EXPECTED_LOGIN_MAX} x 401), "
            f"got {mem_res['counts']}"
        )

        _emit("── Final Verdict ──")
        _emit(
            f"  [PASS] RATE_LIMIT_BACKEND=redis  (--workers 3): "
            f"401={redis_401} (exact configured max={EXPECTED_LOGIN_MAX}), 429={redis_429}"
        )
        _emit(
            f"  [PASS] RATE_LIMIT_BACKEND=memory (--workers 3): "
            f"401={mem_401} (> {EXPECTED_LOGIN_MAX}; per-process memory over-admitted {mem_401 / EXPECTED_LOGIN_MAX:.2f}x!), "
            f"429={mem_429}"
        )

        PROOF_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
        PROOF_LOG_PATH.write_text("\n".join(log_lines) + "\n", encoding="utf-8")
        print(f"\nSaved verbatim proof log to: {PROOF_LOG_PATH}", flush=True)
        return 0
    finally:
        _kill_process_tree(redis_proc)


if __name__ == "__main__":
    raise SystemExit(main())
