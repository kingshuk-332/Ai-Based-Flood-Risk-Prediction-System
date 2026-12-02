"""Live weather endpoint — real data from Open-Meteo (free, no API key required).

HONEST LIMITS:
- Open-Meteo's forecast API is public/keyless and documented at
  https://open-meteo.com/en/docs — this has NOT been exercised against the
  live API from this sandbox (its domain isn't on the network allowlist
  here), but Open-Meteo is a stable, versioned public API (unlike scraping
  CWC/ASDMA HTML), so this is much lower-risk than the scrapers.
- If the upstream call fails (timeout, 5xx, schema change), this raises
  a clear 502 rather than silently returning fabricated numbers — check
  your server logs if the dashboard shows a weather error.
- Coordinates default to Guwahati; pass ?lat=&lng= for a specific district
  (the frontend already has each district's lat/lng in dummyData.js).
"""
from __future__ import annotations

import logging

import httpx
from fastapi import APIRouter, HTTPException, Query, status

router = APIRouter(tags=["Weather"])
logger = logging.getLogger("weather")

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
REQUEST_TIMEOUT = 15.0

# WMO weather codes -> human label (subset relevant to Assam's monsoon climate)
# Full table: https://open-meteo.com/en/docs#weathervariables
_WMO_CONDITION = {
    0: "Clear", 1: "Mostly Clear", 2: "Partly Cloudy", 3: "Overcast",
    45: "Fog", 48: "Fog",
    51: "Light Rain", 53: "Moderate Rain", 55: "Heavy Rain",
    61: "Light Rain", 63: "Moderate Rain", 65: "Heavy Rain",
    80: "Light Rain", 81: "Moderate Rain", 82: "Heavy Rain",
    95: "Thunderstorm", 96: "Thunderstorm", 99: "Thunderstorm",
}

DEFAULT_LAT, DEFAULT_LNG = 26.1445, 91.7362  # Guwahati — used when no district specified


def _condition_from_code(code: int, rainfall_mm: float) -> str:
    label = _WMO_CONDITION.get(code, "Cloudy")
    if rainfall_mm > 60 and "Rain" not in label:
        return "Heavy Rain"
    return label


@router.get("/weather/live")
async def live_weather(lat: float = Query(DEFAULT_LAT), lng: float = Query(DEFAULT_LNG)):
    """Real current-weather snapshot from Open-Meteo for the given (or default Guwahati) coordinates."""
    params = {
        "latitude": lat,
        "longitude": lng,
        "current": "temperature_2m,relative_humidity_2m,precipitation,weather_code,surface_pressure,wind_speed_10m,visibility",
        "timezone": "auto",
    }
    try:
        async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT) as client:
            resp = await client.get(OPEN_METEO_URL, params=params)
            resp.raise_for_status()
    except httpx.HTTPError as exc:
        logger.error("Open-Meteo request failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach the weather provider (Open-Meteo). Try again shortly.",
        ) from exc

    try:
        data = resp.json()
    except ValueError as exc:
        logger.error("Open-Meteo returned malformed JSON: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Weather provider returned invalid JSON.",
        ) from exc

    current = data.get("current") if isinstance(data, dict) else None
    if not isinstance(current, dict) or not current:
        logger.error("Open-Meteo payload missing 'current' object: %r", type(data).__name__)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Weather provider returned an unexpected response shape.")

    rainfall = current.get("precipitation", 0) or 0
    code = current.get("weather_code", 0)

    return {
        "temperature": current.get("temperature_2m"),
        "humidity": current.get("relative_humidity_2m"),
        "windSpeed": current.get("wind_speed_10m"),
        "pressure": current.get("surface_pressure"),
        "visibility": (current.get("visibility") or 10000) / 1000,  # metres -> km
        "rainfallMm": rainfall,
        "condition": _condition_from_code(code, rainfall),
        "source": "Open-Meteo",
        "fetchedAt": current.get("time"),
    }
