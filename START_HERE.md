# Getting real, live data working

This app has two parts:
1. **Frontend** (React + Vite) — what you see in the browser
2. **Backend** (FastAPI) — serves real Assam river-gauge data (Central
   Water Commission, `backend/scrapers/cwc_scraper.py`) from a local
   SQLite database

Without the backend running, the frontend falls back to demo numbers
and shows an amber "backend unreachable" note.

## One-time setup

```bash
# 1. Frontend deps
npm install

# 2. Backend deps (use a venv)
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Mac/Linux:
source .venv/bin/activate
pip install -r backend/requirements.txt

# 3. Copy env config
cp .env.example .env      # Windows: copy .env.example .env

# 4. Create the database + seed districts AND real CWC river-gauge
#    readings — this one command now does everything.
python -m backend.seed
```

You should see `[OK] Ingested real CWC snapshot: 55 stations, 55
readings` in the output. If instead you see `[SKIP] ... readings
already exist` and everything shows 0 in the app, delete
`backend/floodguard.db` and re-run `python -m backend.seed` to get a
fresh database with the real snapshot loaded.

## Every time you run it

Two terminals:

```bash
# Terminal 1 — backend
source .venv/bin/activate   # Windows: .venv\Scripts\activate
uvicorn backend.main:app --reload --port 8000

# Terminal 2 — frontend
npm run dev
```

Open http://localhost:5173 — the Flood Map, Dashboard cards, and
Emergency Alerts page will now show real CWC gauge readings (55
stations across Assam, captured 2026-07-28) and live-computed risk
advisories that update every time you reload.

Login: `admin` / `admin123` (admin) or `user` / `user123` (citizen).

## Honest limits

- The CWC data is a **snapshot from 2026-07-28**, not a continuously
  live feed — India's CWC flood portal has no public API. See the
  comments at the top of `backend/scrapers/cwc_scraper.py` for why, and
  what it'd take to make it genuinely live (browser automation, or
  swapping in Open-Meteo's Flood API for a different but truly live
  metric).
- Only 18 of Assam's ~35 districts have a CWC station that maps
  cleanly to them — the rest show a rainfall-only risk estimate
  (labeled `0.3` baseline ratio in the code) since there's no gauge
  reading to draw on.
- Flood probability is a transparent heuristic (ratio to each station's
  own danger level + rainfall), not a trained ML model.
