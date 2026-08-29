"""Live river discharge fetching from Open-Meteo Flood API (GloFAS model).

Provides real-time river discharge data (m³/s) for each district's lat/lng,
using the same batch-request + cache pattern as live_weather.py.

River discharge is the key real-time signal that replaces the stale CWC
snapshot water-level readings.  The CWC portal has no public API (see
backend/scrapers/cwc_scraper.py docstring for details), so this is the
only source of live river-condition data available without browser
automation.
"""
from __future__ import annotations

import logging
import time
from typing import Any

import httpx

logger = logging.getLogger("live_river")

FLOOD_API_BASE = "https://flood-api.open-meteo.com/v1/flood"
CACHE_TTL_SECONDS = 120  # 2 minutes — same as live_weather

_river_cache: dict[str, Any] = {
    "timestamp": 0.0,
    "district_data": {},
}


async def fetch_all_districts_river(
    districts: list[dict[str, Any]],
) -> dict[str, dict[str, Any]]:
    """Fetch today's river discharge for every district in a single HTTP call.

    Returns ``{district_id: {"discharge": float | None}}``.
    """
    now = time.time()
    if (
        now - _river_cache["timestamp"] < CACHE_TTL_SECONDS
        and _river_cache["district_data"]
    ):
        return _river_cache["district_data"]

    if not districts:
        return {}

    lats = [f"{d['lat']:.4f}" for d in districts]
    lngs = [f"{d['lng']:.4f}" for d in districts]

    params = {
        "latitude": ",".join(lats),
        "longitude": ",".join(lngs),
        "daily": "river_discharge",
        "forecast_days": 1,
    }

    results: dict[str, dict[str, Any]] = {}
    try:
        async with httpx.AsyncClient(
            timeout=10.0,
            headers={"User-Agent": "FloodGuard-Assam/1.0"},
        ) as client:
            resp = await client.get(FLOOD_API_BASE, params=params)
            resp.raise_for_status()
            data = resp.json()

            if isinstance(data, list):
                items = data
            elif isinstance(data, dict):
                items = [data]
            else:
                items = []

            for d, item in zip(districts, items):
                did = d.get("id") or d.get("name", "").lower()
                daily = item.get("daily") or {}
                discharge_list = daily.get("river_discharge") or []
                discharge = (
                    float(discharge_list[0])
                    if discharge_list and discharge_list[0] is not None
                    else None
                )
                results[did] = {"discharge": discharge}

        _river_cache["district_data"] = results
        _river_cache["timestamp"] = now
        logger.info(
            "Fetched live river discharge for %d districts", len(results)
        )

    except Exception as exc:
        logger.warning(
            "Could not fetch river discharge from Open-Meteo Flood API: %s",
            exc,
        )

    return _river_cache.get("district_data", {})
