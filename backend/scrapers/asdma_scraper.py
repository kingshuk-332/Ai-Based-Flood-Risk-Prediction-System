"""ASDMA (Assam State Disaster Management Authority) flood data.

HONEST BACKGROUND:
ASDMA does not publish a structured (HTML table / JSON / CSV) bulletin
feed. What actually exists, per database_raw/asdma.7z, is 108 historical
PDF flood reports spanning 2014-2025, retrieved via the Wayback Machine
archive (web.archive.org) rather than a live scrape of asdma.assam.gov.in.

Those 108 PDFs have already been processed into
dataset/ASDMA_historical_flood_labels.csv, which is what
ml/train_from_preprocessed.py trains on for the flood_event_today label.

`ingest()` reports structured `not_implemented` status cleanly while checking
whether the historical ASDMA label CSV is readable on disk.
"""
from __future__ import annotations

import logging
from pathlib import Path

from backend.config import PROJECT_ROOT

logger = logging.getLogger("scrapers.asdma")
HISTORICAL_LABELS_PATH = PROJECT_ROOT / "dataset" / "ASDMA_historical_flood_labels.csv"


class ScraperError(RuntimeError):
    def __init__(self, message: str, raw=None):
        super().__init__(message)
        self.raw = raw


async def ingest(db=None) -> dict:
    """Report ASDMA ingestion status and verify historical label dataset presence."""
    labels_available = False
    try:
        labels_available = HISTORICAL_LABELS_PATH.is_file()
    except OSError as exc:
        logger.warning("Could not stat ASDMA historical labels at %s: %s", HISTORICAL_LABELS_PATH, exc)

    logger.info(
        "ASDMA live ingestion requested (not implemented); historical_labels_available=%s",
        labels_available,
    )
    return {
        "source": "ASDMA",
        "status": "not_implemented",
        "historical_labels_available": labels_available,
        "note": (
            "No structured live ASDMA feed exists to scrape. Historical ASDMA "
            "flood labels (2014-2025) are already included in the training "
            "dataset via dataset/ASDMA_historical_flood_labels.csv."
        ),
        "events": 0,
        "skipped": [],
    }
