"""Shared flood-risk scoring — one implementation, used everywhere.

CWC gauge water levels are absolute staff-gauge elevations that differ
wildly station to station (90m at one station can be safer than 5m at
another), so risk is always computed as a ratio against *that station's
own* danger/warning level — never as a raw absolute number.
"""
from __future__ import annotations


def station_ratio(water_level_m: float | None, danger_level_m: float | None, warning_level_m: float | None) -> float:
    level = water_level_m or 0
    if danger_level_m and danger_level_m > 0:
        return level / danger_level_m
    if warning_level_m and warning_level_m > 0:
        return level / (warning_level_m * 1.02)
    # No threshold on record for this station — mild default rather than
    # pretending we know the risk.
    return 0.3


def classify(ratio: float, rainfall_mm: float = 0.0) -> tuple[str, int]:
    rain_score = min(1.0, rainfall_mm / 150)
    score = min(99, max(1, round(ratio * 85 + rain_score * 15)))
    if score >= 80:
        risk = "extreme"
    elif score >= 55:
        risk = "high"
    elif score >= 30:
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
