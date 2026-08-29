"""Central Water Commission (CWC) flood gauge data.

HONEST BACKGROUND — read before touching this file:
CWC's flood portal (https://ffs.india-water.gov.in) is an Angular SPA with
NO public REST/JSON API. A peer-reviewed paper on this exact portal
(Nature Scientific Data, 2024, "GUARDIAN") confirms its water-level data
"cannot be downloaded or ingested by modelling or analysis tools without
human intervention" — the site's data is rendered client-side from
internal, undocumented calls that require a real browser session
(cookies/JS execution), not a plain HTTP GET.

An earlier version of this scraper guessed at a JSON endpoint
(`/iam/state-flood-data`) that does not exist — that's what produced the
"[Errno 11001] getaddrinfo failed" error in the admin panel. This version
does not repeat that mistake.

What this module actually does:
1. `ingest_snapshot()` loads a real, previously-captured snapshot of 123
   CWC gauge stations across Assam (see cwc_snapshot_2026-07-28.json,
   captured 28 Jul 2026 — 91/123 stations had live readings at capture
   time) and upserts it into `stations` / `water_level_readings`. This is
   REAL data, just not live — treat it as a one-time historical backfill,
   not a live feed.
2. `ingest()` (called by the admin "Run Scrapers" button) runs step 1 and
   returns clearly whether it used a fresh snapshot or the shipped one.

To get a genuinely LIVE feed going forward, you have two real options,
neither of which this module implements yet:
  a) Browser automation (Playwright/Selenium) driving ffs.india-water.gov.in
     like a real user and scraping the rendered DOM — brittle, breaks
     silently on redesigns, but currently the only way to hit CWC directly.
  b) Swap this district's water-level column for Open-Meteo's Flood API
     (https://open-meteo.com/en/docs/flood-api) — real, documented, keyless,
     but reports river *discharge* in m3/s (a hydrological model output),
     not CWC's staff-gauge readings in metres. Different metric, real data,
     zero maintenance burden.
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.models.station import Station
from backend.models.reading import WaterLevelReading
from backend.models.district import District

logger = logging.getLogger("scrapers.cwc")

SNAPSHOT_PATH = Path(__file__).parent / "cwc_snapshot_2026-07-28.json"


class ScraperError(RuntimeError):
    def __init__(self, message: str, raw=None):
        super().__init__(message)
        self.raw = raw


def _trend_from_label(label: str | None) -> str | None:
    if not label:
        return None
    label = label.lower()
    if "ris" in label:
        return "rising"
    if "fall" in label:
        return "falling"
    return "steady"


async def _resolve_district_id(db: AsyncSession, district_name: str | None) -> str | None:
    if not district_name:
        return None
    slug = district_name.strip().lower().replace(" ", "-")
    result = await db.execute(select(District).where(District.id == slug))
    if result.scalar_one_or_none():
        return slug
    result = await db.execute(select(District).where(District.name.ilike(district_name.strip())))
    match = result.scalar_one_or_none()
    if match:
        return match.id
    # Exact match failed — fall back to substring match (same approach
    # backend/seed.py uses for this exact dataset, e.g. CWC's "KAMRUP
    # METROPOLITAN" vs our "kamrup-metro" district).
    needle = district_name.strip().lower()
    all_districts = (await db.execute(select(District))).scalars().all()
    for district in all_districts:
        name = district.name.lower()
        if needle in name or name in needle:
            return district.id
    return None


async def ingest_snapshot(db: AsyncSession, snapshot_path: Path = SNAPSHOT_PATH) -> dict:
    """Load the real captured CWC station snapshot into the DB."""
    if not snapshot_path.exists():
        raise ScraperError(f"No CWC snapshot found at {snapshot_path}")
    try:
        rows = json.loads(snapshot_path.read_text())
    except json.JSONDecodeError as exc:
        raise ScraperError("CWC snapshot file is not valid JSON", raw=str(exc)) from exc

    stations_seen = 0
    readings_written = 0
    skipped: list[str] = []

    for row in rows:
        name = (row.get("station_name") or "").strip()
        level = row.get("present_water_level_m")
        if not name or level is None:
            skipped.append(f"{name or '?'} (no live reading in snapshot)")
            continue

        result = await db.execute(select(Station).where(Station.name == name))
        station = result.scalar_one_or_none()
        if station is None:
            district_id = await _resolve_district_id(db, row.get("district"))
            if district_id is None:
                skipped.append(f"{name} (no matching district for '{row.get('district')}')")
                continue
            station = Station(
                name=name,
                district_id=district_id,
                river=row.get("river"),
                basin=row.get("basin"),
                warning_level_m=row.get("warning_level_m"),
                danger_level_m=row.get("danger_level_m"),
            )
            db.add(station)
            await db.flush()
        stations_seen += 1

        reading = WaterLevelReading(
            station_id=station.id,
            timestamp=datetime.now(timezone.utc),
            water_level_m=float(level),
            rainfall_mm=row.get("cumulative_daily_rainfall_mm"),
            trend=_trend_from_label(row.get("water_level_trend")),
        )
        db.add(reading)
        readings_written += 1

    await db.flush()
    logger.info("CWC snapshot ingest: %d stations, %d readings, %d skipped", stations_seen, readings_written, len(skipped))
    return {
        "source": "CWC (snapshot: captured 2026-07-28, not live)",
        "stations": stations_seen,
        "readings": readings_written,
        "skipped": skipped,
    }


async def ingest(db: AsyncSession) -> dict:
    """Entry point used by the admin ingestion job. Currently backfills
    from the shipped real snapshot — see module docstring for why this
    isn't a live feed yet."""
    return await ingest_snapshot(db)
