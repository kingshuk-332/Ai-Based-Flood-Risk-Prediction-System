"""Tests for B11: live telemetry 404 on unknown districts (no Guwahati fallback),
strict HTTP status + JSON shape validation, per-district 5-10 min TTL cache,
isLive/reason contract, and specific (httpx.HTTPError, ValueError, KeyError) handling."""
from __future__ import annotations

import asyncio
from pathlib import Path

from fastapi.testclient import TestClient
import httpx
import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from backend.database import Base, get_db
from backend.main import app
from backend.models.district import District
import backend.routers.predict as predict_router
from backend.seed import DISTRICTS_SEED
import backend.services.live_river as live_river_mod
import backend.services.live_weather as live_weather_mod


@pytest.fixture()
def seeded_client(tmp_path):
    predict_router.reset_predict_rate_limit()
    if hasattr(predict_router, "clear_live_telemetry_cache"):
        predict_router.clear_live_telemetry_cache()

    db_path = tmp_path / "b11_telemetry_test.db"
    eng = create_async_engine(f"sqlite+aiosqlite:///{db_path}")
    session_factory = async_sessionmaker(eng, expire_on_commit=False)

    async def _seed():
        async with eng.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        async with session_factory() as session:
            for d in DISTRICTS_SEED:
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

    asyncio.run(_seed())

    async def _override_get_db():
        async with session_factory() as session:
            yield session

    prev_override = app.dependency_overrides.get(get_db)
    app.dependency_overrides[get_db] = _override_get_db
    try:
        yield TestClient(app)
    finally:
        if prev_override is not None:
            app.dependency_overrides[get_db] = prev_override
        else:
            app.dependency_overrides.pop(get_db, None)
        if hasattr(predict_router, "clear_live_telemetry_cache"):
            predict_router.clear_live_telemetry_cache()
        predict_router.reset_predict_rate_limit()
        asyncio.run(eng.dispose())


def test_unknown_district_returns_404_and_never_calls_upstream(seeded_client, monkeypatch):
    calls: list[str] = []

    def _handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        return httpx.Response(200, json={})

    monkeypatch.setattr(predict_router, "_TELEMETRY_HTTP_TRANSPORT", httpx.MockTransport(_handler))

    res = seeded_client.get("/api/predict/live/unknown-district-atlantis")
    assert res.status_code == 404
    assert calls == []


def test_live_telemetry_success_and_per_district_ttl_cache_hit(seeded_client, monkeypatch):
    calls: list[str] = []

    def _handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        if "flood-api.open-meteo.com" in str(request.url):
            return httpx.Response(200, json={"daily": {"river_discharge": [18450.24]}})
        return httpx.Response(
            200,
            json={
                "current": {"temperature_2m": 29.4, "relative_humidity_2m": 88.0, "precipitation": 5.2, "weather_code": 63},
                "daily": {"precipitation_sum": [42.5, 68.0]},
                "hourly": {"soil_moisture_0_to_1cm": [0.49]},
            },
        )

    monkeypatch.setattr(predict_router, "_TELEMETRY_HTTP_TRANSPORT", httpx.MockTransport(_handler))
    predict_router.clear_live_telemetry_cache()

    # 1st request for majuli -> hits upstream (2 requests: weather + flood)
    r1 = seeded_client.get("/api/predict/live/majuli")
    assert r1.status_code == 200
    b1 = r1.json()
    assert b1["isLive"] is True
    assert b1["district"] == "majuli"
    assert b1["districtName"] == "Majuli"
    assert b1["rainfall"] == 42.5
    assert b1["forecastRainfall"] == 68.0
    assert b1["riverDischargeM3s"] == 18450.2
    assert b1["riverLevel"] == 18450.2
    assert b1["temperature"] == 29.4
    assert b1["humidity"] == 88.0
    assert b1["soilMoisture"] == 49.0
    assert len(calls) == 2

    # 2nd request for majuli within 5-10 min TTL -> served from cache (0 new upstream calls)
    r2 = seeded_client.get("/api/predict/live/majuli")
    assert r2.status_code == 200
    assert r2.json() == b1
    assert len(calls) == 2

    # Request for different district (barpeta) -> misses majuli's cache entry, hits upstream (+2 calls)
    r3 = seeded_client.get("/api/predict/live/barpeta")
    assert r3.status_code == 200
    assert r3.json()["district"] == "barpeta"
    assert len(calls) == 4

    # Clearing cache forces fresh upstream fetch
    predict_router.clear_live_telemetry_cache()
    r4 = seeded_client.get("/api/predict/live/majuli")
    assert r4.status_code == 200
    assert len(calls) == 6


def test_live_telemetry_timeout_returns_fallback_with_reason(seeded_client, monkeypatch):
    def _timeout_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("Open-Meteo upstream read timed out", request=request)

    monkeypatch.setattr(predict_router, "_TELEMETRY_HTTP_TRANSPORT", httpx.MockTransport(_timeout_handler))
    predict_router.clear_live_telemetry_cache()

    res = seeded_client.get("/api/predict/live/dhemaji")
    assert res.status_code == 200
    body = res.json()
    assert body["isLive"] is False
    assert body["reason"]
    assert "timeout" in body["reason"].lower() or "timed out" in body["reason"].lower()


def test_live_telemetry_http_500_returns_fallback_with_reason(seeded_client, monkeypatch):
    def _500_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, json={"error": "upstream gateway error"}, request=request)

    monkeypatch.setattr(predict_router, "_TELEMETRY_HTTP_TRANSPORT", httpx.MockTransport(_500_handler))
    predict_router.clear_live_telemetry_cache()

    res = seeded_client.get("/api/predict/live/dhemaji")
    assert res.status_code == 200
    body = res.json()
    assert body["isLive"] is False
    assert body["reason"]
    assert "500" in body["reason"] or "http" in body["reason"].lower()


def test_live_telemetry_malformed_json_and_bad_shape_return_fallback(seeded_client, monkeypatch):
    # Case 1: invalid JSON syntax
    def _bad_json_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=b"<<<not-valid-json", request=request)

    monkeypatch.setattr(predict_router, "_TELEMETRY_HTTP_TRANSPORT", httpx.MockTransport(_bad_json_handler))
    predict_router.clear_live_telemetry_cache()

    r_syntax = seeded_client.get("/api/predict/live/jorhat")
    assert r_syntax.status_code == 200
    b_syntax = r_syntax.json()
    assert b_syntax["isLive"] is False
    assert b_syntax["reason"]

    # Case 2: valid JSON, missing required Open-Meteo structure
    def _bad_shape_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"unexpected": "payload"}, request=request)

    monkeypatch.setattr(predict_router, "_TELEMETRY_HTTP_TRANSPORT", httpx.MockTransport(_bad_shape_handler))
    predict_router.clear_live_telemetry_cache()

    r_shape = seeded_client.get("/api/predict/live/jorhat")
    assert r_shape.status_code == 200
    b_shape = r_shape.json()
    assert b_shape["isLive"] is False
    assert b_shape["reason"]


def test_live_weather_and_river_services_ttl_validation_and_no_bare_except(monkeypatch):
    for mod in (predict_router, live_weather_mod, live_river_mod):
        src = Path(mod.__file__).read_text(encoding="utf-8")
        assert "except Exception" not in src, f"Bare 'except Exception' found in {mod.__file__}"

    assert 300 <= live_weather_mod.CACHE_TTL_SECONDS <= 600
    assert 300 <= live_river_mod.CACHE_TTL_SECONDS <= 600
    assert 300 <= predict_router.LIVE_TELEMETRY_TTL_SECONDS <= 600

    weather_calls = 0
    river_calls = 0

    def _w_handler(request: httpx.Request) -> httpx.Response:
        nonlocal weather_calls
        weather_calls += 1
        return httpx.Response(
            200,
            json={
                "current": {"temperature_2m": 27.8, "relative_humidity_2m": 84.0, "precipitation": 3.0, "weather_code": 61, "wind_speed_10m": 11.2},
                "daily": {"precipitation_sum": [18.4]},
            },
        )

    def _r_handler(request: httpx.Request) -> httpx.Response:
        nonlocal river_calls
        river_calls += 1
        return httpx.Response(200, json={"daily": {"river_discharge": [4320.5]}})

    monkeypatch.setattr(live_weather_mod, "_WEATHER_HTTP_TRANSPORT", httpx.MockTransport(_w_handler))
    monkeypatch.setattr(live_river_mod, "_RIVER_HTTP_TRANSPORT", httpx.MockTransport(_r_handler))
    live_weather_mod.clear_weather_cache()
    live_river_mod.clear_river_cache()

    sample_districts = [{"id": "baksa", "name": "Baksa", "lat": 26.7167, "lng": 91.2167}]

    async def _exercise_services():
        w1 = await live_weather_mod.fetch_all_districts_weather(sample_districts)
        w2 = await live_weather_mod.fetch_all_districts_weather(sample_districts)
        assert w1["baksa"]["rainfall"] == 18.4
        assert w1["baksa"]["isLive"] is True
        assert w2 == w1
        assert weather_calls == 1

        r1 = await live_river_mod.fetch_all_districts_river(sample_districts)
        r2 = await live_river_mod.fetch_all_districts_river(sample_districts)
        assert r1["baksa"]["discharge"] == 4320.5
        assert r1["baksa"]["isLive"] is True
        assert r2 == r1
        assert river_calls == 1

    asyncio.run(_exercise_services())
