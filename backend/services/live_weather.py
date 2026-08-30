"""Live weather fetching and caching service using Open-Meteo API."""
from __future__ import annotations

import logging
import time
from typing import Any
import httpx

logger = logging.getLogger("live_weather")

OPEN_METEO_BASE = "https://api.open-meteo.com/v1/forecast"
CACHE_TTL_SECONDS = 120  # 2 minutes cache

_weather_cache: dict[str, Any] = {
    "timestamp": 0.0,
    "district_data": {},
    "state_average": {
        "rainfall": 0.0,
        "temperature": 27.5,
        "humidity": 82,
        "condition": "Cloudy",
    }
}

# WMO Weather interpretation codes
_WMO_CONDITION = {
    0: "Clear Sky", 1: "Mainly Clear", 2: "Partly Cloudy", 3: "Overcast",
    45: "Foggy", 48: "Rime Fog",
    51: "Light Drizzle", 53: "Moderate Drizzle", 55: "Dense Drizzle",
    61: "Light Rain", 63: "Moderate Rain", 65: "Heavy Rain",
    80: "Light Showers", 81: "Moderate Showers", 82: "Violent Showers",
    95: "Thunderstorm", 96: "Thunderstorm with Hail", 99: "Severe Thunderstorm",
}


def _condition_for_code(code: int, rainfall: float) -> str:
    label = _WMO_CONDITION.get(code, "Partly Cloudy")
    if rainfall > 20 and "Rain" not in label and "Thunderstorm" not in label:
        return "Heavy Rain"
    if rainfall > 5 and "Rain" not in label and "Drizzle" not in label:
        return "Moderate Rain"
    return label


async def fetch_all_districts_weather(districts: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Fetch real-time weather for multiple districts in a single batch request.
    
    Uses daily precipitation_sum (accumulated today) as the primary rainfall figure,
    since current.precipitation is the instantaneous rate which is 0 whenever
    it's not actively raining at this exact second.
    """
    now = time.time()
    if now - _weather_cache["timestamp"] < CACHE_TTL_SECONDS and _weather_cache["district_data"]:
        return _weather_cache["district_data"]

    if not districts:
        return {}

    lats = [f"{d['lat']:.4f}" for d in districts]
    lngs = [f"{d['lng']:.4f}" for d in districts]

    params = {
        "latitude": ",".join(lats),
        "longitude": ",".join(lngs),
        # current: for temperature, humidity, weather code, wind
        "current": "temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m",
        # daily: accumulated precipitation today — far more meaningful than instantaneous rate
        "daily": "precipitation_sum",
        "timezone": "Asia/Kolkata",
        "forecast_days": 1,
    }

    results = {}
    try:
        async with httpx.AsyncClient(timeout=10.0, headers={"User-Agent": "FloodGuard-Assam/1.0"}) as client:
            resp = await client.get(OPEN_METEO_BASE, params=params)
            resp.raise_for_status()
            data = resp.json()

            if isinstance(data, list):
                items = data
            elif isinstance(data, dict):
                items = [data]
            else:
                items = []

            total_rain = 0.0
            total_temp = 0.0
            total_hum = 0.0

            for d, item in zip(districts, items):
                did = d.get("id") or d.get("name", "").lower()
                curr = item.get("current") or {}
                daily = item.get("daily") or {}

                # Prefer today's accumulated rainfall sum over instantaneous current rate
                daily_rain_list = daily.get("precipitation_sum") or []
                daily_rain = float(daily_rain_list[0]) if daily_rain_list else None
                current_rain = float(curr.get("precipitation") or 0.0)

                # Use daily sum if available (and positive), otherwise fall back to current rate
                rain = daily_rain if (daily_rain is not None and daily_rain >= 0) else current_rain

                temp = float(curr.get("temperature_2m") or 28.0)
                hum = float(curr.get("relative_humidity_2m") or 80.0)
                code = int(curr.get("weather_code") or 0)
                condition = _condition_for_code(code, rain)

                results[did] = {
                    "rainfall": round(rain, 1),
                    "temperature": round(temp, 1),
                    "humidity": round(hum, 1),
                    "weatherCode": code,
                    "condition": condition,
                    "windSpeed": curr.get("wind_speed_10m", 0.0),
                }

                total_rain += rain
                total_temp += temp
                total_hum += hum

            count = len(items) or 1
            avg_rain = round(total_rain / count, 1)
            _weather_cache["state_average"] = {
                "rainfall": avg_rain,
                "temperature": round(total_temp / count, 1),
                "humidity": round(total_hum / count, 1),
                "condition": (
                    "Extremely Heavy Rain" if avg_rain >= 115.6
                    else "Heavy Rain" if avg_rain >= 64.5
                    else "Moderate Rain" if avg_rain >= 15.6
                    else "Light Rain" if avg_rain >= 2.5
                    else "Partly Cloudy"
                ),
            }
            _weather_cache["district_data"] = results
            _weather_cache["timestamp"] = now

    except Exception as exc:
        logger.warning("Could not fetch real-time Open-Meteo batch weather: %s", exc)

    return _weather_cache["district_data"]


def get_cached_state_average() -> dict[str, Any]:
    return _weather_cache["state_average"]
