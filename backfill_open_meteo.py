"""Backfill historical humidity, temperature, soil moisture, and river
discharge for every Assam district so the flood model can finally use
riverLevel / humidity / temperature / soilMoisture instead of ignoring them.

WHY THIS EXISTS
----------------
`dataset/assam_flood_ml_dataset.csv` only has rainfall + static geography.
There is NO historical humidity/temp/soil-moisture/river data anywhere in
this repo — the CWC scraper only has a single-day snapshot, and the live
`weather.py` router never persists what it fetches. Without history you
cannot train on these columns, only display them.

WHAT THIS SCRIPT DOES
----------------------
Two free, keyless, documented Open-Meteo endpoints, one row per
(district, date):

1. Archive API (weather)      -> daily mean temperature_2m, relative_humidity_2m,
   https://archive-api.open-meteo.com/v1/archive   soil_moisture_0_to_7cm
2. Flood API (river discharge) -> daily river_discharge (m3/s)
   https://flood-api.open-meteo.com/v1/flood

HONEST LIMITS (read before you trust the output)
--------------------------------------------------
- River discharge (m3/s, a modelled hydrological output) is NOT the same
  physical quantity as a CWC staff-gauge water level (m). It is a real,
  historical, per-district proxy for "how much water is moving through
  the basin" — genuinely useful as a flood-risk feature — but don't
  relabel it "water level in metres" anywhere downstream.
- Open-Meteo's historical soil moisture layer starts 1991; humidity/temp
  go back to 1940, so full coverage for our 2015-2025 training window.
- This script was written and reviewed but NOT executed against the live
  API in this sandbox — archive-api.open-meteo.com / flood-api.open-meteo.com
  are not on this container's network allowlist. Run it yourself locally
  or in the app's normal backend environment; add a couple of test rows
  to `ml/tests/test_pipeline.py` once you can confirm shapes/columns.
- Rate limiting: Open-Meteo's free tier is generous but not unlimited.
  This script does one request per district (not per district-day) using
  the API's native start_date/end_date range + daily granularity, so it's
  33 requests total per data source, not 33 * 3800 days.

USAGE
-----
    pip install httpx pandas --break-system-packages
    python backfill_open_meteo.py \
        --start 2015-05-08 --end 2025-12-31 \
        --out-weather dataset/Assam_Weather_Historical.csv \
        --out-river dataset/Assam_River_Historical.csv

Then feed both CSVs into ml/build_enriched_dataset.py (next step).
"""
from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

import httpx
import pandas as pd

ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
FLOOD_URL = "https://flood-api.open-meteo.com/v1/flood"
REQUEST_TIMEOUT = 30.0
RETRY = 3
SLEEP_BETWEEN_CALLS = 1.0  # be polite to a free public API

# Approximate district-centroid coordinates for all 33 Assam districts.
# Keys MUST match ml/preprocessed/district_label_mapping.json exactly
# (lowercase, matches district_encoded mapping used at training time).
DISTRICT_COORDS = {
    "baksa": (26.7167, 91.2167),
    "barpeta": (26.3200, 91.0000),
    "biswanath": (26.7333, 93.1500),
    "bongaigaon": (26.4769, 90.5583),
    "cachar": (24.8333, 92.7789),
    "charaideo": (27.0333, 94.9333),
    "chirang": (26.5333, 90.6167),
    "darrang": (26.4500, 92.0333),
    "dhemaji": (27.4833, 94.5667),
    "dhubri": (26.0200, 89.9800),
    "dibrugarh": (27.4728, 94.9120),
    "dima hasao": (25.3500, 93.0167),
    "goalpara": (26.1667, 90.6167),
    "golaghat": (26.5147, 93.9647),
    "hailakandi": (24.6833, 92.5667),
    "hojai": (26.0000, 92.8500),
    "jorhat": (26.7509, 94.2037),
    "kamrup": (26.3000, 91.5000),
    "kamrup metropolitan": (26.1445, 91.7362),
    "karbi anglong east": (26.0500, 93.7000),
    "karbi anglong west": (25.8333, 93.4333),
    "karimganj": (24.8697, 92.3597),
    "kokrajhar": (26.4000, 90.2667),
    "lakhimpur": (27.2333, 94.1000),
    "majuli": (26.9508, 94.1656),
    "morigaon": (26.2500, 92.3333),
    "nagaon": (26.3500, 92.6833),
    "nalbari": (26.4465, 91.4372),
    "sivasagar": (26.9850, 94.6367),
    "sonitpur": (26.6333, 92.8000),
    "south salmara-mankachar": (25.9000, 89.8667),
    "tinsukia": (27.4833, 95.3667),
    "udalguri": (26.7500, 92.1000),
}


def _get_with_retry(client: httpx.Client, url: str, params: dict) -> dict:
    last_error = None
    for attempt in range(1, RETRY + 1):
        try:
            resp = client.get(url, params=params, timeout=REQUEST_TIMEOUT)
            resp.raise_for_status()
            return resp.json()
        except httpx.HTTPError as exc:
            last_error = exc
            print(f"    attempt {attempt}/{RETRY} failed: {exc}", file=sys.stderr)
            time.sleep(2 * attempt)
    raise RuntimeError(f"Giving up on {url} params={params}: {last_error}")


def fetch_weather(client: httpx.Client, district: str, lat: float, lng: float, start: str, end: str) -> pd.DataFrame:
    params = {
        "latitude": lat,
        "longitude": lng,
        "start_date": start,
        "end_date": end,
        "daily": "temperature_2m_mean,relative_humidity_2m_mean,soil_moisture_0_to_7cm_mean",
        "timezone": "auto",
    }
    data = _get_with_retry(client, ARCHIVE_URL, params)
    daily = data.get("daily", {})
    if not daily or "time" not in daily:
        raise RuntimeError(f"Unexpected Archive API response shape for {district}: {data}")
    frame = pd.DataFrame(
        {
            "date": daily["time"],
            "district": district,
            "temperature_c": daily.get("temperature_2m_mean"),
            "humidity_pct": daily.get("relative_humidity_2m_mean"),
            "soil_moisture_pct": daily.get("soil_moisture_0_to_7cm_mean"),
        }
    )
    return frame


def fetch_river(client: httpx.Client, district: str, lat: float, lng: float, start: str, end: str) -> pd.DataFrame:
    params = {
        "latitude": lat,
        "longitude": lng,
        "start_date": start,
        "end_date": end,
        "daily": "river_discharge",
        "timezone": "auto",
    }
    data = _get_with_retry(client, FLOOD_URL, params)
    daily = data.get("daily", {})
    if not daily or "time" not in daily:
        raise RuntimeError(f"Unexpected Flood API response shape for {district}: {data}")
    frame = pd.DataFrame(
        {
            "date": daily["time"],
            "district": district,
            "river_discharge_m3s": daily.get("river_discharge"),
        }
    )
    return frame


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--start", default="2015-05-08", help="YYYY-MM-DD, match training data start")
    parser.add_argument("--end", default="2025-12-31", help="YYYY-MM-DD")
    parser.add_argument("--out-weather", default="dataset/Assam_Weather_Historical.csv")
    parser.add_argument("--out-river", default="dataset/Assam_River_Historical.csv")
    parser.add_argument(
        "--districts",
        default=None,
        help="Comma-separated subset of district keys for a quick test run (default: all 33)",
    )
    args = parser.parse_args()

    districts = (
        [d.strip().lower() for d in args.districts.split(",")]
        if args.districts
        else list(DISTRICT_COORDS.keys())
    )
    unknown = [d for d in districts if d not in DISTRICT_COORDS]
    if unknown:
        raise SystemExit(f"Unknown district(s), not in DISTRICT_COORDS: {unknown}")

    weather_frames, river_frames = [], []
    with httpx.Client() as client:
        for i, district in enumerate(districts, 1):
            lat, lng = DISTRICT_COORDS[district]
            print(f"[{i}/{len(districts)}] {district}: fetching weather history...")
            weather_frames.append(fetch_weather(client, district, lat, lng, args.start, args.end))
            time.sleep(SLEEP_BETWEEN_CALLS)
            print(f"[{i}/{len(districts)}] {district}: fetching river discharge history...")
            river_frames.append(fetch_river(client, district, lat, lng, args.start, args.end))
            time.sleep(SLEEP_BETWEEN_CALLS)

    weather_df = pd.concat(weather_frames, ignore_index=True)
    river_df = pd.concat(river_frames, ignore_index=True)

    Path(args.out_weather).parent.mkdir(parents=True, exist_ok=True)
    weather_df.to_csv(args.out_weather, index=False)
    river_df.to_csv(args.out_river, index=False)

    print(f"\nWrote {len(weather_df)} rows -> {args.out_weather}")
    print(f"Wrote {len(river_df)} rows -> {args.out_river}")
    print(
        "\nNext: merge these into dataset/assam_flood_ml_dataset.csv on "
        "(district, date) inside ml/build_enriched_dataset.py, add the new "
        "columns to MODEL_FEATURES in ml/pipeline.py, then retrain."
    )


if __name__ == "__main__":
    main()
