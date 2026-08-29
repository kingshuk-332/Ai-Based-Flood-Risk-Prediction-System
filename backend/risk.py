"""Shared flood-risk scoring — one implementation, used everywhere.

CWC gauge water levels are absolute staff-gauge elevations that differ
wildly station to station (90m at one station can be safer than 5m at
another), so risk is always computed as a ratio against *that station's
own* danger/warning level — never as a raw absolute number.
"""
from __future__ import annotations

# If the most recent DB water-level reading is older than this many hours
# the system will prefer the live Open-Meteo discharge signal instead.
READING_STALE_HOURS = 24


def station_ratio(water_level_m: float | None, danger_level_m: float | None, warning_level_m: float | None) -> float:
    level = water_level_m or 0
    if danger_level_m and danger_level_m > 0:
        return level / danger_level_m
    if warning_level_m and warning_level_m > 0:
        return level / (warning_level_m * 1.02)
    # No threshold on record for this station — mild default rather than
    # pretending we know the risk.
    return 0.3


def discharge_to_flood_ratio(discharge_m3s: float | None) -> float:
    """Convert live river discharge at a GloFAS grid cell to a flood ratio.

    The Open-Meteo Flood API returns GloFAS model output at ~5 km grid
    resolution.  Values represent the *local grid cell* discharge, not the
    full cross-section of a major river — so numbers are much smaller than
    you might expect for the Brahmaputra.

    The mapping below is calibrated against observed GloFAS grid-cell
    values for the Assam basin during the 2024–2026 monsoon cycles:

        <  2  m³/s  →  ratio 0.20–0.30  (dry / normal base-flow)
         2–10 m³/s  →  ratio 0.30–0.60  (normal monsoon flow)
        10–30 m³/s  →  ratio 0.60–0.85  (elevated — advisory level)
        30–80 m³/s  →  ratio 0.85–1.00  (high — warning level)
        80–200 m³/s →  ratio 1.00–1.15  (very high — danger level)
        >200  m³/s  →  ratio 1.15–1.50  (extreme — above danger)

    Returns a value in [0.15, 1.50] that can be passed directly to
    ``classify()`` as the ``ratio`` argument.
    """
    if discharge_m3s is None or discharge_m3s < 0:
        return 0.3  # unknown — mild default

    if discharge_m3s < 2:
        return 0.20 + discharge_m3s * 0.05
    if discharge_m3s < 10:
        return 0.30 + (discharge_m3s - 2) / 8 * 0.30
    if discharge_m3s < 30:
        return 0.60 + (discharge_m3s - 10) / 20 * 0.25
    if discharge_m3s < 80:
        return 0.85 + (discharge_m3s - 30) / 50 * 0.15
    if discharge_m3s < 200:
        return 1.00 + (discharge_m3s - 80) / 120 * 0.15
    return min(1.50, 1.15 + (discharge_m3s - 200) / 800 * 0.35)


def classify(ratio: float, rainfall_mm: float = 0.0) -> tuple[str, int]:
    # River level contribution based on ratio to danger level
    if ratio < 0.70:
        base_river_prob = max(5.0, ratio * 25.0)  # 5% to 17.5%
    elif ratio < 0.85:
        base_river_prob = 17.5 + ((ratio - 0.70) / 0.15) * 17.5  # 17.5% to 35%
    elif ratio < 0.95:
        base_river_prob = 35.0 + ((ratio - 0.85) / 0.10) * 30.0  # 35% to 65%
    elif ratio < 1.05:
        base_river_prob = 65.0 + ((ratio - 0.95) / 0.10) * 20.0  # 65% to 85%
    else:
        base_river_prob = min(98.0, 85.0 + (ratio - 1.05) * 30.0)  # 85% to 98%

    # Rainfall contribution
    if rainfall_mm <= 5.0:
        rain_prob = rainfall_mm * 0.4  # 0 to 2%
    elif rainfall_mm <= 25.0:
        rain_prob = 2.0 + ((rainfall_mm - 5.0) / 20.0) * 10.0  # 2% to 12%
    elif rainfall_mm <= 65.0:
        rain_prob = 12.0 + ((rainfall_mm - 25.0) / 40.0) * 20.0  # 12% to 32%
    else:
        rain_prob = min(40.0, 32.0 + (rainfall_mm - 65.0) * 0.2)  # 32% to 40%

    score = min(99, max(1, round(base_river_prob * 0.80 + rain_prob)))

    if score >= 75:
        risk = "extreme"
    elif score >= 50:
        risk = "high"
    elif score >= 25:
        risk = "moderate"
    else:
        risk = "safe"
    return risk, score


ADVISORY_TEXT = {
    "extreme": "Immediate evacuation of low-lying areas advised. Move to the nearest designated shelter now.",
    "high": "Prepare for possible evacuation. Move valuables and livestock to higher ground and monitor bulletins closely.",
    "moderate": "Stay alert and monitor official bulletins. Keep an emergency kit ready.",
    "safe": "No immediate action required. Continue routine monitoring.",
}


def advisory_for(risk: str) -> str:
    return ADVISORY_TEXT.get(risk, ADVISORY_TEXT["safe"])
