"""Live river discharge fetching and per-district TTL caching from Open-Meteo Flood API."""
from __future__ import annotations

import logging
import time
from typing import Any

import httpx


logger = logging.getLogger("live_river")

FLOOD_API_BASE = "https://flood-api.open-meteo.com/v1/flood"
CACHE_TTL_SECONDS = 300  # 5 minutes per-district TTL cache

_RIVER_HTTP_TRANSPORT: httpx.AsyncBaseTransport | None = None

_district_river_cache: dict[str, tuple[float, dict[str, Any]]] = {}


def clear_river_cache() -> None:
    """Clear per-district river discharge cache (for tests)."""
    _district_river_cache.clear()


def _validate_river_item(item: Any) -> float | None:
    if not isinstance(item, dict):
        raise ValueError("Expected JSON object per district in Open-Meteo Flood response.")
    if "daily" not in item:
        raise KeyError("Missing 'daily' key in Open-Meteo Flood response.")
    daily = item["daily"]
    if not isinstance(daily, dict) or "river_discharge" not in daily:
        raise KeyError("Missing 'daily.river_discharge' key in Open-Meteo Flood response.")
    discharge_list = daily["river_discharge"]
    if not isinstance(discharge_list, list) or len(discharge_list) == 0:
        raise ValueError("Open-Meteo 'daily.river_discharge' must be a non-empty list.")
    first = discharge_list[0]
    if first is None:
        return None
    if isinstance(first, bool) or not isinstance(first, (int, float, str)):
        raise ValueError(f"Invalid river_discharge element type {type(first).__name__}.")
    return round(float(first), 1)


async def fetch_all_districts_river(
    districts: list[dict[str, Any]],
) -> dict[str, dict[str, Any]]:
    """Fetch today's river discharge per district using a 5-minute per-district TTL cache."""
    if not districts:
        return {}

    now = time.monotonic()
    assembled: dict[str, dict[str, Any]] = {}
    missing_districts: list[dict[str, Any]] = []

    for d in districts:
        did = str(d.get("id") or d.get("name", "")).lower()
        cached = _district_river_cache.get(did)
        if cached is not None and (now - cached[0]) < CACHE_TTL_SECONDS:
            assembled[did] = dict(cached[1])
        else:
            missing_districts.append(d)

    if not missing_districts:
        return assembled

    lats = [f"{float(d['lat']):.4f}" for d in missing_districts]
    lngs = [f"{float(d['lng']):.4f}" for d in missing_districts]
    params = {
        "latitude": ",".join(lats),
        "longitude": ",".join(lngs),
        "daily": "river_discharge",
        "forecast_days": 1,
    }

    try:
        async with httpx.AsyncClient(
            timeout=10.0,
            headers={"User-Agent": "FloodPred/1.0"},
            transport=_RIVER_HTTP_TRANSPORT,
        ) as client:
            resp = await client.get(FLOOD_API_BASE, params=params)
            resp.raise_for_status()
            data = resp.json()

        if len(missing_districts) == 1 and isinstance(data, dict):
            items = [data]
        elif isinstance(data, list) and len(data) == len(missing_districts):
            items = data
        else:
            raise ValueError("Unexpected Open-Meteo batch flood JSON shape.")

        fetch_ts = time.monotonic()
        for d, item in zip(missing_districts, items):
            did = str(d.get("id") or d.get("name", "")).lower()
            discharge = _validate_river_item(item)
            entry = {
                "discharge": discharge,
                "isLive": True,
                "reason": None,
            }
            _district_river_cache[did] = (fetch_ts, entry)
            assembled[did] = dict(entry)

        logger.info("Fetched live river discharge for %d districts", len(missing_districts))
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        reason = f"{type(exc).__name__}: {exc}"
        logger.warning("Could not fetch river discharge from Open-Meteo Flood API: %s", reason)
        for d in missing_districts:
            did = str(d.get("id") or d.get("name", "")).lower()
            stale = _district_river_cache.get(did)
            if stale is not None:
                assembled[did] = {**stale[1], "isLive": False, "reason": f"Stale cache used ({reason})"}
            else:
                assembled[did] = {"discharge": None, "isLive": False, "reason": reason}

    return assembled
