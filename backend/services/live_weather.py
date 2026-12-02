"""Live weather fetching and per-district TTL caching service using Open-Meteo API."""
from __future__ import annotations

import logging
import time
from typing import Any

import httpx


logger = logging.getLogger("live_weather")

OPEN_METEO_BASE = "https://api.open-meteo.com/v1/forecast"
CACHE_TTL_SECONDS = 300  # 5 minutes per-district TTL cache

_WEATHER_HTTP_TRANSPORT: httpx.AsyncBaseTransport | None = None

_district_weather_cache: dict[str, tuple[float, dict[str, Any]]] = {}
_state_average: dict[str, Any] = {
    "rainfall": 0.0,
    "temperature": 27.5,
    "humidity": 82,
    "condition": "Cloudy",
}

_WMO_CONDITION = {
    0: "Clear Sky",
    1: "Mainly Clear",
    2: "Partly Cloudy",
    3: "Overcast",
    45: "Foggy",
    48: "Rime Fog",
    51: "Light Drizzle",
    53: "Moderate Drizzle",
    55: "Dense Drizzle",
    61: "Light Rain",
    63: "Moderate Rain",
    65: "Heavy Rain",
    80: "Light Showers",
    81: "Moderate Showers",
    82: "Violent Showers",
    95: "Thunderstorm",
    96: "Thunderstorm with Hail",
    99: "Severe Thunderstorm",
}


def clear_weather_cache() -> None:
    """Clear per-district weather cache and reset state averages (for tests)."""
    _district_weather_cache.clear()
    _state_average.update(
        {
            "rainfall": 0.0,
            "temperature": 27.5,
            "humidity": 82,
            "condition": "Cloudy",
        }
    )


def _to_float(value: Any, field_name: str) -> float:
    if value is None or isinstance(value, bool) or not isinstance(value, (int, float, str)):
        raise ValueError(f"Expected numeric value for {field_name}, got {type(value).__name__}.")
    return float(value)


def _condition_for_code(code: int, rainfall: float) -> str:
    label = _WMO_CONDITION.get(code, "Partly Cloudy")
    if rainfall > 20 and "Rain" not in label and "Thunderstorm" not in label:
        return "Heavy Rain"
    if rainfall > 5 and "Rain" not in label and "Drizzle" not in label:
        return "Moderate Rain"
    return label


def _validate_weather_item(item: Any) -> tuple[float, float, float, int, float]:
    if not isinstance(item, dict):
        raise ValueError("Expected JSON object per district in Open-Meteo weather response.")
    if "current" not in item or "daily" not in item:
        raise KeyError("Missing required 'current' or 'daily' keys in Open-Meteo weather response.")

    curr = item["current"]
    daily = item["daily"]
    if not isinstance(curr, dict) or not isinstance(daily, dict):
        raise ValueError("Open-Meteo 'current' and 'daily' sections must be JSON objects.")

    daily_rain_list = daily.get("precipitation_sum")
    if not isinstance(daily_rain_list, list) or len(daily_rain_list) == 0:
        raise ValueError("Open-Meteo 'daily.precipitation_sum' must be a non-empty list.")

    daily_rain = _to_float(daily_rain_list[0], "daily.precipitation_sum[0]") if daily_rain_list[0] is not None else None
    current_rain = _to_float(curr.get("precipitation", 0.0), "current.precipitation") if curr.get("precipitation") is not None else 0.0
    rain = daily_rain if (daily_rain is not None and daily_rain >= 0) else current_rain

    temp = _to_float(curr["temperature_2m"], "current.temperature_2m")
    hum = _to_float(curr["relative_humidity_2m"], "current.relative_humidity_2m")
    code_raw = curr.get("weather_code", 0)
    code = int(_to_float(code_raw if code_raw is not None else 0, "current.weather_code"))
    wind = _to_float(curr.get("wind_speed_10m", 0.0), "current.wind_speed_10m") if curr.get("wind_speed_10m") is not None else 0.0
    return rain, temp, hum, code, wind


def _recompute_state_average(entries: list[dict[str, Any]]) -> None:
    live_entries = [e for e in entries if e.get("isLive")]
    if not live_entries:
        return
    count = len(live_entries)
    avg_rain = round(sum(float(e["rainfall"]) for e in live_entries) / count, 1)
    avg_temp = round(sum(float(e["temperature"]) for e in live_entries) / count, 1)
    avg_hum = round(sum(float(e["humidity"]) for e in live_entries) / count, 1)
    _state_average.update(
        {
            "rainfall": avg_rain,
            "temperature": avg_temp,
            "humidity": avg_hum,
            "condition": (
                "Extremely Heavy Rain"
                if avg_rain >= 115.6
                else "Heavy Rain"
                if avg_rain >= 64.5
                else "Moderate Rain"
                if avg_rain >= 15.6
                else "Light Rain"
                if avg_rain >= 2.5
                else "Partly Cloudy"
            ),
        }
    )


async def fetch_all_districts_weather(districts: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Fetch real-time weather for districts using a per-district 5-minute TTL cache."""
    if not districts:
        return {}

    now = time.monotonic()
    assembled: dict[str, dict[str, Any]] = {}
    missing_districts: list[dict[str, Any]] = []

    for d in districts:
        did = str(d.get("id") or d.get("name", "")).lower()
        cached = _district_weather_cache.get(did)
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
        "current": "temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m",
        "daily": "precipitation_sum",
        "timezone": "Asia/Kolkata",
        "forecast_days": 1,
    }

    try:
        async with httpx.AsyncClient(
            timeout=10.0,
            headers={"User-Agent": "FloodPred/1.0"},
            transport=_WEATHER_HTTP_TRANSPORT,
        ) as client:
            resp = await client.get(OPEN_METEO_BASE, params=params)
            resp.raise_for_status()
            data = resp.json()

        if len(missing_districts) == 1 and isinstance(data, dict):
            items = [data]
        elif isinstance(data, list) and len(data) == len(missing_districts):
            items = data
        else:
            raise ValueError("Unexpected Open-Meteo batch weather JSON shape.")

        fetch_ts = time.monotonic()
        for d, item in zip(missing_districts, items):
            did = str(d.get("id") or d.get("name", "")).lower()
            rain, temp, hum, code, wind = _validate_weather_item(item)
            entry = {
                "rainfall": round(rain, 1),
                "temperature": round(temp, 1),
                "humidity": round(hum, 1),
                "weatherCode": code,
                "condition": _condition_for_code(code, rain),
                "windSpeed": round(wind, 1),
                "isLive": True,
                "reason": None,
            }
            _district_weather_cache[did] = (fetch_ts, entry)
            assembled[did] = dict(entry)

        _recompute_state_average(list(assembled.values()))
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        reason = f"{type(exc).__name__}: {exc}"
        logger.warning("Could not fetch real-time Open-Meteo batch weather: %s", reason)
        for d in missing_districts:
            did = str(d.get("id") or d.get("name", "")).lower()
            stale = _district_weather_cache.get(did)
            if stale is not None:
                fallback_entry = {**stale[1], "isLive": False, "reason": f"Stale cache used ({reason})"}
                assembled[did] = fallback_entry

    return assembled


def get_cached_state_average() -> dict[str, Any]:
    return dict(_state_average)
