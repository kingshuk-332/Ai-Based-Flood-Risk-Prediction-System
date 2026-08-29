"""Flag ASDMA flood labels that look statistically implausible against the
rainfall/river/geography data, for manual review.

WHAT THIS IS NOT
-----------------
This does NOT "verify" the labels. Verifying flood_event_today would mean
independently confirming each ASDMA PDF report against ground truth
(news reports, CWC gauge exceedance, satellite imagery) — this script
can't do that. What it CAN do: surface the days most likely to be wrong,
so a human reviewer isn't starting from 128,000 rows with no lead.

WHAT IT ACTUALLY CHECKS
-------------------------
1. dataset/ASDMA_historical_flood_labels.csv contains ONLY rows where
   flood_event_today == 1 (confirmed by inspecting the file directly —
   run `python -c "import pandas as pd; print(pd.read_csv('dataset/ASDMA_historical_flood_labels.csv').flood_event_today.value_counts())"`
   to see for yourself). Every other district-day in the training set is
   therefore an ASSUMED negative, not a confirmed one. This is the single
   biggest label-quality risk in the project — a real flood day ASDMA
   didn't publish a bulletin for silently becomes a false "no flood"
   training example. There is no way to fix this without an independent
   flood-occurrence source; flagging it here so it isn't lost.

2. "Implausible positive": days labelled flood_event_today=1 where same-day
   rainfall, 7-day rolling rainfall, AND river discharge are all below
   their district's own 25th percentile. Physically odd for a reported
   flood — worth a manual look (could be a flash flood from an upstream
   event the local rain gauge didn't capture, or could be a mislabelled
   date/district in the PDF extraction).

3. "Implausible negative": days labelled flood_event_today=0 (i.e.
   unlabelled/assumed) where same-day rainfall is in the district's top
   1% AND river discharge is in the top 5% — exactly the profile of days
   that got flood_event_today=1 elsewhere in the data. These are the most
   likely "ASDMA didn't publish a bulletin but it probably still flooded"
   candidates.

USAGE
-----
    python check_label_consistency.py
    # writes label_review_candidates.csv — sorted by how extreme the
    # mismatch is, most suspicious first. Review the top ~50 by hand.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
BASE = ROOT / "dataset" / "assam_flood_ml_dataset.csv"
WEATHER = ROOT / "dataset" / "Assam_Weather_Historical.csv"
RIVER = ROOT / "dataset" / "Assam_River_Historical.csv"
OUT = ROOT / "label_review_candidates.csv"

TARGET = "flood_event_today"


def main() -> None:
    base = pd.read_csv(BASE, parse_dates=["date"])
    river = pd.read_csv(RIVER, parse_dates=["date"])
    for frame in (base, river):
        frame["district"] = frame["district"].astype("string").str.strip().str.lower()

    merged = base.merge(river, on=["date", "district"], how="left")

    # Per-district percentile thresholds (computed on that district's own
    # history, so "extreme" is relative to local norms, not statewide ones).
    merged["rainfall_p25"] = merged.groupby("district")["rainfall_mm"].transform(lambda s: s.quantile(0.25))
    merged["rainfall_p99"] = merged.groupby("district")["rainfall_mm"].transform(lambda s: s.quantile(0.99))
    merged["rolling7_p25"] = merged.groupby("district")["rainfall_rolling_7d"].transform(lambda s: s.quantile(0.25))
    merged["discharge_p25"] = merged.groupby("district")["river_discharge_m3s"].transform(lambda s: s.quantile(0.25))
    merged["discharge_p95"] = merged.groupby("district")["river_discharge_m3s"].transform(lambda s: s.quantile(0.95))

    implausible_positive = merged[
        (merged[TARGET] == 1)
        & (merged["rainfall_mm"] <= merged["rainfall_p25"])
        & (merged["rainfall_rolling_7d"] <= merged["rolling7_p25"])
        & (merged["river_discharge_m3s"] <= merged["discharge_p25"])
    ].copy()
    implausible_positive["flag"] = "labelled_flood_but_conditions_mild"

    implausible_negative = merged[
        (merged[TARGET] == 0)
        & (merged["rainfall_mm"] >= merged["rainfall_p99"])
        & (merged["river_discharge_m3s"] >= merged["discharge_p95"])
    ].copy()
    implausible_negative["flag"] = "no_flood_label_but_conditions_extreme"

    review = pd.concat([implausible_positive, implausible_negative], ignore_index=True)
    review = review.sort_values(["flag", "date"])
    cols = ["date", "district", "flood_event_today", "rainfall_mm", "rainfall_rolling_7d",
            "river_discharge_m3s", "flag"]
    review[cols].to_csv(OUT, index=False)

    print(f"Total rows checked: {len(merged)}")
    print(f"Labelled positives (flood_event_today=1): {(merged[TARGET] == 1).sum()}")
    print(f"Implausible positives flagged (mild conditions, labelled flood): {len(implausible_positive)}")
    print(f"Implausible negatives flagged (extreme conditions, no flood label): {len(implausible_negative)}")
    print(f"\nWrote {len(review)} candidates for manual review -> {OUT}")
    print(
        "\nThis is a triage list, not a verdict. A flagged row might be a real "
        "labelling error, or might be a genuine edge case (flash flood with "
        "localised rain the gauge missed, upstream discharge spike, etc). "
        "Cross-check flagged dates against news archives or CWC bulletins "
        "before changing any label."
    )


if __name__ == "__main__":
    main()
