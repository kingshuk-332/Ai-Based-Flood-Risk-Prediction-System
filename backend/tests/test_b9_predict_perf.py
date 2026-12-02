"""Tests for B9: cached artifact + anyio threadpool inference, physical upper bounds (422),
per-IP rate limiting on /api/predict and /api/predict/live/* (429 + Retry-After + reset),
and 50-sequential + 20-concurrent ASGI latency benchmarks."""
from __future__ import annotations

import asyncio
import time

import anyio.to_thread
from fastapi.testclient import TestClient
import httpx
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from backend.database import Base, get_db
from backend.main import app
from backend.models.district import District
import backend.routers.predict as predict_router
from backend.seed import DISTRICTS_SEED
from ml.artifact import load_artifact


def test_predict_runs_cpu_inference_in_anyio_threadpool(monkeypatch):
    predict_router.reset_predict_rate_limit()

    threadpool_calls: list[str] = []
    real_run_sync = anyio.to_thread.run_sync

    async def _spy_run_sync(func, *args, **kwargs):
        threadpool_calls.append(getattr(func, "__name__", str(func)))
        return await real_run_sync(func, *args, **kwargs)

    monkeypatch.setattr(anyio.to_thread, "run_sync", _spy_run_sync)

    client = TestClient(app)
    res = client.post(
        "/api/predict",
        json={
            "district": "barpeta",
            "rainfall": 45.0,
            "forecastRainfall": 35.0,
            "riverDischargeM3s": 6000.0,
        },
    )
    assert res.status_code == 200
    assert len(threadpool_calls) >= 1


def test_physical_upper_bounds_return_422():
    predict_router.reset_predict_rate_limit()
    client = TestClient(app)

    # Rainfall > 2500 mm -> 422
    r1 = client.post(
        "/api/predict",
        json={"district": "barpeta", "rainfall": 2501.0, "forecastRainfall": 50.0},
    )
    assert r1.status_code == 422

    # Forecast rainfall > 2500 mm -> 422
    r2 = client.post(
        "/api/predict",
        json={"district": "barpeta", "rainfall": 50.0, "forecastRainfall": 3000.0},
    )
    assert r2.status_code == 422

    # River discharge > 150000 m3/s -> 422 (both riverDischargeM3s and deprecated riverLevel)
    r3 = client.post(
        "/api/predict",
        json={"district": "barpeta", "rainfall": 50.0, "riverDischargeM3s": 150001.0},
    )
    assert r3.status_code == 422

    r4 = client.post(
        "/api/predict",
        json={"district": "barpeta", "rainfall": 50.0, "riverLevel": 200000.0},
    )
    assert r4.status_code == 422

    # Exact upper bounds succeed
    ok = client.post(
        "/api/predict",
        json={"district": "barpeta", "rainfall": 2500.0, "forecastRainfall": 2500.0, "riverDischargeM3s": 150000.0},
    )
    assert ok.status_code == 200


def test_per_ip_rate_limit_predict_and_live_with_retry_after_and_reset(tmp_path, monkeypatch):
    predict_router.reset_predict_rate_limit()
    monkeypatch.setattr(predict_router, "PREDICT_MAX_REQUESTS", 4)
    monkeypatch.setattr(predict_router, "PREDICT_LIVE_MAX_REQUESTS", 3)

    db_path = tmp_path / "b9_rate_limit_test.db"
    eng = create_async_engine(f"sqlite+aiosqlite:///{db_path}")
    session_factory = async_sessionmaker(eng, expire_on_commit=False)

    async def _init_db():
        async with eng.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        async with session_factory() as session:
            d = DISTRICTS_SEED[1]  # barpeta
            session.add(
                District(
                    id=d["id"],
                    name=d["name"],
                    lat=d["lat"],
                    lng=d["lng"],
                    river=d["river"],
                    population=d["population"],
                    elevation=d["elevation"],
                )
            )
            await session.commit()

    asyncio.run(_init_db())

    async def _override_get_db():
        async with session_factory() as session:
            yield session

    prev_override = app.dependency_overrides.get(get_db)
    app.dependency_overrides[get_db] = _override_get_db
    try:
        client = TestClient(app)
        payload = {"district": "barpeta", "rainfall": 30.0, "forecastRainfall": 20.0}

        for _ in range(4):
            res = client.post("/api/predict", json=payload)
            assert res.status_code == 200

        blocked = client.post("/api/predict", json=payload)
        assert blocked.status_code == 429
        assert "Retry-After" in blocked.headers
        assert int(blocked.headers["Retry-After"]) >= 1

        # Reset function restores quota immediately for tests
        predict_router.reset_predict_rate_limit()
        after_reset = client.post("/api/predict", json=payload)
        assert after_reset.status_code == 200

        # Also verify rate limit on /api/predict/live/*
        predict_router.reset_predict_rate_limit()
        for _ in range(3):
            live_res = client.get("/api/predict/live/barpeta")
            assert live_res.status_code == 200

        live_blocked = client.get("/api/predict/live/barpeta")
        assert live_blocked.status_code == 429
        assert "Retry-After" in live_blocked.headers
        assert int(live_blocked.headers["Retry-After"]) >= 1
    finally:
        if prev_override is not None:
            app.dependency_overrides[get_db] = prev_override
        else:
            app.dependency_overrides.pop(get_db, None)
        predict_router.reset_predict_rate_limit()
        asyncio.run(eng.dispose())


def test_50_sequential_and_20_concurrent_asgi_latency_benchmark():
    predict_router.reset_predict_rate_limit()
    payload = {
        "district": "kamrup-metro",
        "rainfall": 85.0,
        "forecastRainfall": 70.0,
        "riverDischargeM3s": 12000.0,
        "temperature": 28.0,
        "humidity": 85.0,
        "soilMoisture": 45.0,
    }

    async def _run_benchmark():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as ac:
            # Warmup once
            warm = await ac.post("/api/predict", json=payload)
            assert warm.status_code == 200
            predict_router.reset_predict_rate_limit()

            # 1. BEFORE simulation: 50 sequential calls with cache cleared each call (uncached disk load)
            t0_uncached = time.perf_counter()
            for _ in range(50):
                load_artifact.cache_clear()
                resp = await ac.post("/api/predict", json=payload)
                assert resp.status_code == 200
            uncached_total_s = time.perf_counter() - t0_uncached
            uncached_avg_ms = (uncached_total_s / 50.0) * 1000.0

            predict_router.reset_predict_rate_limit()
            # Ensure artifact is warm in cache
            await ac.post("/api/predict", json=payload)
            predict_router.reset_predict_rate_limit()

            # 2. AFTER: 50 sequential cached + threadpool calls
            t0_cached = time.perf_counter()
            for _ in range(50):
                resp = await ac.post("/api/predict", json=payload)
                assert resp.status_code == 200
            cached_total_s = time.perf_counter() - t0_cached
            cached_avg_ms = (cached_total_s / 50.0) * 1000.0

            predict_router.reset_predict_rate_limit()

            # 3. 20 concurrent calls via ASGITransport
            t0_conc = time.perf_counter()
            conc_resps = await asyncio.gather(*[ac.post("/api/predict", json=payload) for _ in range(20)])
            conc_total_s = time.perf_counter() - t0_conc
            for r in conc_resps:
                assert r.status_code == 200

            predict_router.reset_predict_rate_limit()
            return uncached_avg_ms, cached_avg_ms, conc_total_s * 1000.0

    uncached_ms, cached_ms, conc_20_ms = asyncio.run(_run_benchmark())
    speedup = uncached_ms / max(cached_ms, 0.01)
    print(
        f"\n[B9 PERF] 50 seq uncached avg={uncached_ms:.2f} ms | "
        f"50 seq cached+threadpool avg={cached_ms:.2f} ms (speedup={speedup:.2f}x, "
        f"vs ~180ms cold baseline={180.0 / max(cached_ms, 0.01):.1f}x) | "
        f"20 concurrent total={conc_20_ms:.2f} ms ({conc_20_ms / 20.0:.2f} ms/req)"
    )
    assert cached_ms < 60.0, f"Expected >3x faster than ~180ms uncached baseline, got {cached_ms:.2f} ms"
    assert cached_ms < uncached_ms
