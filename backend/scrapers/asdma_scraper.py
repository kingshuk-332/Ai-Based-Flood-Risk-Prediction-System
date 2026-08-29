"""ASDMA (Assam State Disaster Management Authority) flood data.

HONEST BACKGROUND:
ASDMA does not publish a structured (HTML table / JSON / CSV) bulletin
feed. What actually exists, per database_raw/asdma.7z, is 108 historical
PDF flood reports spanning 2014-2025, retrieved via the Wayback Machine
archive (web.archive.org) rather than a live scrape of asdma.assam.gov.in
— the earlier version of this file assumed an HTML `table.bulletin-table`
that doesn't correspond to anything on the real site.

Those 108 PDFs have already been processed into
dataset/ASDMA_historical_flood_labels.csv, which is what
ml/train_from_preprocessed.py actually trains on for the flood_event_today
label — so the real ASDMA data IS in this project's model, just not via
a live "run scraper now" path.

There is currently no implemented live ASDMA ingestion. Building one for
real would mean either:
  a) PDF-parsing new reports as ASDMA publishes them (their bulletins are
     PDFs, not HTML — needs a PDF text/table extractor, not BeautifulSoup)
  b) Periodically re-running something like the Wayback Machine capture
     used to build the historical archive

`ingest()` raises a clear NotImplementedError rather than pretending to
have scraped something.
"""
from __future__ import annotations

import logging

logger = logging.getLogger("scrapers.asdma")


class ScraperError(RuntimeError):
    def __init__(self, message: str, raw=None):
        super().__init__(message)
        self.raw = raw


async def ingest(db=None) -> dict:
    """No live ASDMA feed is implemented — see module docstring. Historical
    ASDMA labels are already baked into the training dataset separately."""
    logger.info("ASDMA live ingestion requested but not implemented — see module docstring")
    return {
        "source": "ASDMA",
        "status": "not_implemented",
        "note": (
            "No structured live ASDMA feed exists to scrape. Historical ASDMA "
            "flood labels (2014-2025) are already included in the training "
            "dataset via dataset/ASDMA_historical_flood_labels.csv."
        ),
        "events": 0,
        "skipped": [],
    }
