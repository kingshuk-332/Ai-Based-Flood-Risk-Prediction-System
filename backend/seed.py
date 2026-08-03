"""Database seeder — creates tables and populates demo data.

Run once:
    python -m backend.seed
"""
from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone, timedelta
from pathlib import Path

from sqlalchemy import select

from backend.auth import hash_password
from backend.config import get_settings
from backend.database import AsyncSessionLocal, Base, engine

# Import all models so Base.metadata sees them
from backend.models import (  # noqa: F401
    User, District, Station, WaterLevelReading,
    Alert, FloodEvent, Shelter, Hospital,
)

settings = get_settings()
DATABASE_RAW = Path(settings.DATABASE_RAW_DIR)


# ──────────────────────────────────────────────────────────────────────────────
# Seed data (mirrors src/data/dummyData.js exactly)
# ──────────────────────────────────────────────────────────────────────────────

DISTRICTS_SEED = [
    {"id": "dhemaji", "name": "Dhemaji", "lat": 27.4833, "lng": 94.5667, "river": "Brahmaputra", "population": 686133, "elevation": 102, "rainfall": 182, "waterLevel": 8.2},
    {"id": "dibrugarh", "name": "Dibrugarh", "lat": 27.4728, "lng": 94.9120, "river": "Brahmaputra", "population": 1326335, "elevation": 108, "rainfall": 145, "waterLevel": 7.4},
    {"id": "lakhimpur", "name": "Lakhimpur", "lat": 27.2333, "lng": 94.1000, "river": "Subansiri", "population": 1042137, "elevation": 95, "rainfall": 168, "waterLevel": 7.9},
    {"id": "jorhat", "name": "Jorhat", "lat": 26.7509, "lng": 94.2037, "river": "Brahmaputra", "population": 1092256, "elevation": 116, "rainfall": 98, "waterLevel": 5.6},
    {"id": "sivasagar", "name": "Sivasagar", "lat": 26.9850, "lng": 94.6367, "river": "Dikhow", "population": 1151050, "elevation": 104, "rainfall": 112, "waterLevel": 6.1},
    {"id": "golaghat", "name": "Golaghat", "lat": 26.5147, "lng": 93.9647, "river": "Dhansiri", "population": 1066888, "elevation": 98, "rainfall": 88, "waterLevel": 4.9},
    {"id": "majuli", "name": "Majuli", "lat": 26.9508, "lng": 94.1656, "river": "Brahmaputra", "population": 167304, "elevation": 85, "rainfall": 201, "waterLevel": 9.1},
    {"id": "nagaon", "name": "Nagaon", "lat": 26.3500, "lng": 92.6833, "river": "Kolong", "population": 2823768, "elevation": 61, "rainfall": 132, "waterLevel": 6.8},
    {"id": "morigaon", "name": "Morigaon", "lat": 26.2500, "lng": 92.3333, "river": "Brahmaputra", "population": 957423, "elevation": 58, "rainfall": 156, "waterLevel": 7.5},
    {"id": "kamrup-metro", "name": "Kamrup Metropolitan", "lat": 26.1445, "lng": 91.7362, "river": "Brahmaputra", "population": 1253938, "elevation": 55, "rainfall": 76, "waterLevel": 4.2},
    {"id": "kamrup", "name": "Kamrup", "lat": 26.3000, "lng": 91.5000, "river": "Brahmaputra", "population": 1517542, "elevation": 49, "rainfall": 92, "waterLevel": 5.1},
    {"id": "barpeta", "name": "Barpeta", "lat": 26.3200, "lng": 91.0000, "river": "Beki", "population": 1693622, "elevation": 44, "rainfall": 121, "waterLevel": 6.4},
    {"id": "nalbari", "name": "Nalbari", "lat": 26.4465, "lng": 91.4372, "river": "Pagladiya", "population": 771639, "elevation": 47, "rainfall": 84, "waterLevel": 4.6},
    {"id": "bongaigaon", "name": "Bongaigaon", "lat": 26.4769, "lng": 90.5583, "river": "Aai", "population": 738804, "elevation": 42, "rainfall": 103, "waterLevel": 5.4},
    {"id": "goalpara", "name": "Goalpara", "lat": 26.1667, "lng": 90.6167, "river": "Brahmaputra", "population": 1008183, "elevation": 39, "rainfall": 138, "waterLevel": 6.9},
    {"id": "dhubri", "name": "Dhubri", "lat": 26.0200, "lng": 89.9800, "river": "Brahmaputra", "population": 1949258, "elevation": 33, "rainfall": 178, "waterLevel": 8.6},
    {"id": "cachar", "name": "Cachar", "lat": 24.8333, "lng": 92.7789, "river": "Barak", "population": 1736319, "elevation": 28, "rainfall": 96, "waterLevel": 5.0},
    {"id": "karimganj", "name": "Karimganj", "lat": 24.8697, "lng": 92.3597, "river": "Kushiyara", "population": 1228686, "elevation": 22, "rainfall": 109, "waterLevel": 5.7},
]

ALERTS_SEED = [
    {"district_id": "majuli", "level": "extreme", "expected_level": "9.4 m", "action": "Immediate evacuation of low-lying char areas advised."},
    {"district_id": "dhubri", "level": "extreme", "expected_level": "8.9 m", "action": "Relocate to nearest flood shelter within 6 hours."},
    {"district_id": "dhemaji", "level": "extreme", "expected_level": "8.6 m", "action": "Embankment breach risk high; avoid riverside routes."},
    {"district_id": "morigaon", "level": "high", "expected_level": "7.7 m", "action": "Move livestock and essentials to higher ground."},
    {"district_id": "nagaon", "level": "high", "expected_level": "7.0 m", "action": "Stay alert; embankment monitoring in progress."},
    {"district_id": "sivasagar", "level": "moderate", "expected_level": "6.2 m", "action": "Keep emergency kit ready; monitor local bulletins."},
    {"district_id": "kamrup-metro", "level": "safe", "expected_level": "4.3 m", "action": "No action required. Conditions stable."},
]

SHELTERS_SEED = [
    {"name": "Majuli Higher Secondary Relief Camp", "district_id": "majuli", "capacity": 800, "distance_km": 2.1},
    {"name": "Dhubri Govt. College Shelter", "district_id": "dhubri", "capacity": 1200, "distance_km": 3.4},
    {"name": "Dhemaji Community Hall", "district_id": "dhemaji", "capacity": 500, "distance_km": 1.8},
    {"name": "Nagaon Town Hall Relief Centre", "district_id": "nagaon", "capacity": 600, "distance_km": 2.5},
    {"name": "Barpeta District Stadium Camp", "district_id": "barpeta", "capacity": 900, "distance_km": 1.2},
    {"name": "Morigaon Flood Relief Centre", "district_id": "morigaon", "capacity": 700, "distance_km": 3.0},
]

HOSPITALS_SEED = [
    {"name": "Majuli Civil Hospital", "district_id": "majuli", "contact": "+91-3775-222-101", "distance_km": 3.0},
    {"name": "Dhubri District Hospital", "district_id": "dhubri", "contact": "+91-3662-231-045", "distance_km": 4.6},
    {"name": "Dhemaji Civil Hospital", "district_id": "dhemaji", "contact": "+91-3750-222-089", "distance_km": 2.7},
    {"name": "Nagaon BP Civil Hospital", "district_id": "nagaon", "contact": "+91-3672-222-133", "distance_km": 1.9},
    {"name": "Barpeta Medical College", "district_id": "barpeta", "contact": "+91-3666-261-301", "distance_km": 2.3},
    {"name": "Jorhat Medical College Hospital", "district_id": "jorhat", "contact": "+91-376-232-0621", "distance_km": 3.5},
]

FLOOD_EVENTS_SEED = [
    {"district_id": "majuli", "year": 2024, "month": "Jul", "affected_population": 42000, "economic_loss_cr": 18.2},
    {"district_id": "dhubri", "year": 2024, "month": "Aug", "affected_population": 61000, "economic_loss_cr": 24.6},
    {"district_id": "dhemaji", "year": 2023, "month": "Jun", "affected_population": 38000, "economic_loss_cr": 15.1},
    {"district_id": "morigaon", "year": 2023, "month": "Jul", "affected_population": 29500, "economic_loss_cr": 11.4},
    {"district_id": "nagaon", "year": 2022, "month": "Jul", "affected_population": 55000, "economic_loss_cr": 21.8},
    {"district_id": "barpeta", "year": 2022, "month": "Aug", "affected_population": 33000, "economic_loss_cr": 13.7},
    {"district_id": "dhubri", "year": 2021, "month": "Jun", "affected_population": 47000, "economic_loss_cr": 17.9},
]


# ──────────────────────────────────────────────────────────────────────────────
# Seeder logic
# ──────────────────────────────────────────────────────────────────────────────

async def seed():
    print("FloodGuard Assam -- Database Seeder")
    print("=" * 50)

    # Create all tables
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    print("[OK] Tables created (or already exist)")

    async with AsyncSessionLocal() as db:
        # -- Users --
        existing = (await db.execute(select(User).where(User.username == "admin"))).scalar_one_or_none()
        if not existing:
            db.add(User(username="admin", email="admin@floodguard.in", hashed_password=hash_password("admin123"), role="admin"))
            db.add(User(username="user", email="user@floodguard.in", hashed_password=hash_password("user123"), role="user"))
            await db.flush()
            print("[OK] Seeded 2 demo users (admin / user)")
        else:
            print("[SKIP] Users already exist")

        # ── Districts ──
        existing_count = (await db.execute(select(District))).scalars().all()
        if not existing_count:
            for d in DISTRICTS_SEED:
                db.add(District(
                    id=d["id"], name=d["name"], lat=d["lat"], lng=d["lng"],
                    river=d["river"], population=d["population"], elevation=d["elevation"],
                ))
            await db.flush()
            print(f"[OK] Seeded {len(DISTRICTS_SEED)} districts")
        else:
            print(f"[SKIP] {len(existing_count)} districts already exist")

        # -- CWC Stations from weather.json --
        existing_stations = (await db.execute(select(Station))).scalars().all()
        if not existing_stations:
            weather_path = DATABASE_RAW / "weather.json"
            if weather_path.exists():
                stations_data = json.loads(weather_path.read_text(encoding="utf-8"))
                # Map district names from CWC (uppercase) to our slugs
                district_ids = {d["name"].lower(): d["id"] for d in DISTRICTS_SEED}
                count = 0
                for s in stations_data:
                    district_name = (s.get("district") or "").strip().lower()
                    district_id = district_ids.get(district_name)
                    if not district_id:
                        # Try partial match
                        for name, did in district_ids.items():
                            if district_name in name or name in district_name:
                                district_id = did
                                break
                    if not district_id:
                        continue  # Skip stations we can't map

                    db.add(Station(
                        name=s.get("station_name", "Unknown"),
                        district_id=district_id,
                        river=s.get("river"),
                        basin=s.get("basin"),
                        division=s.get("division"),
                        lat=s.get("latitude"),
                        lng=s.get("longitude"),
                        warning_level_m=s.get("warning_level_m"),
                        danger_level_m=s.get("danger_level_m"),
                        highest_flood_level_m=s.get("highest_flood_level_m"),
                    ))
                    count += 1
                await db.flush()
                print(f"[OK] Seeded {count} CWC monitoring stations from weather.json")
            else:
                print("[WARN] weather.json not found, skipping stations")
        else:
            print(f"[SKIP] {len(existing_stations)} stations already exist")

        # -- Seed initial water level readings for demo data --
        existing_readings = (await db.execute(select(WaterLevelReading))).scalars().all()
        if not existing_readings:
            all_stations = (await db.execute(select(Station))).scalars().all()
            # Map district_id -> seed data for rainfall/waterLevel
            district_seed_map = {d["id"]: d for d in DISTRICTS_SEED}
            now = datetime.now(timezone.utc)
            reading_count = 0
            for station in all_stations:
                seed_data = district_seed_map.get(station.district_id)
                if not seed_data:
                    continue
                # Create 7 days of readings for chart trends
                for day_offset in range(7):
                    ts = now - timedelta(days=6 - day_offset)
                    # Simulate gradually increasing values
                    factor = 0.5 + 0.5 * (day_offset / 6)
                    db.add(WaterLevelReading(
                        station_id=station.id,
                        timestamp=ts,
                        water_level_m=round(seed_data["waterLevel"] * factor, 1),
                        rainfall_mm=round(seed_data["rainfall"] * factor, 1),
                        trend="rising" if day_offset > 3 else "steady",
                    ))
                    reading_count += 1
            await db.flush()
            print(f"[OK] Seeded {reading_count} water level readings (7 days x stations)")
        else:
            print(f"[SKIP] {len(existing_readings)} readings already exist")

        # -- Real CWC river-gauge readings (captured snapshot) --
        # This is what actually powers live river levels / flood risk on the
        # Flood Map and Dashboard — without it every reading is 0.
        from backend.scrapers import cwc_scraper
        existing_readings_check = (await db.execute(select(WaterLevelReading))).scalars().all()
        if not existing_readings_check:
            try:
                cwc_result = await cwc_scraper.ingest_snapshot(db)
                await db.flush()
                print(f"[OK] Ingested real CWC snapshot: {cwc_result['stations']} stations, {cwc_result['readings']} readings")
            except cwc_scraper.ScraperError as exc:
                print(f"[WARN] Could not load CWC snapshot: {exc}")
        else:
            print(f"[SKIP] {len(existing_readings_check)} water level readings already exist")

        # -- Alerts --
        # NOTE: static ALERTS_SEED rows are intentionally NOT auto-seeded
        # anymore — /api/alerts now computes live advisories from real
        # district risk on every request (see backend/routers/alerts.py),
        # and a stale seeded row saying "extreme" next to a live "safe"
        # for the same district is more confusing than no seed data at all.
        # Admins can still add manual alerts via POST /api/alerts.
        existing_alerts = (await db.execute(select(Alert))).scalars().all()
        print(f"[SKIP] Alerts are computed live now — {len(existing_alerts)} manual alerts on record")

        # -- Shelters --
        existing_shelters = (await db.execute(select(Shelter))).scalars().all()
        if not existing_shelters:
            for s in SHELTERS_SEED:
                db.add(Shelter(**s))
            await db.flush()
            print(f"[OK] Seeded {len(SHELTERS_SEED)} flood relief shelters")
        else:
            print(f"[SKIP] {len(existing_shelters)} shelters already exist")

        # -- Hospitals --
        existing_hospitals = (await db.execute(select(Hospital))).scalars().all()
        if not existing_hospitals:
            for h in HOSPITALS_SEED:
                db.add(Hospital(**h))
            await db.flush()
            print(f"[OK] Seeded {len(HOSPITALS_SEED)} hospitals")
        else:
            print(f"[SKIP] {len(existing_hospitals)} hospitals already exist")

        # -- Flood Events --
        existing_events = (await db.execute(select(FloodEvent))).scalars().all()
        if not existing_events:
            for e in FLOOD_EVENTS_SEED:
                db.add(FloodEvent(**e))
            await db.flush()
            print(f"[OK] Seeded {len(FLOOD_EVENTS_SEED)} historical flood events")
        else:
            print(f"[SKIP] {len(existing_events)} flood events already exist")

        await db.commit()

    print("=" * 50)
    print("Database seeding complete!")


if __name__ == "__main__":
    asyncio.run(seed())
