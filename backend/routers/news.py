"""News feed endpoint — real headlines from Google News RSS (free, no API key).

HONEST LIMITS:
- Google News RSS (news.google.com/rss/search) is an unofficial but widely
  used public feed — no key needed, but no SLA either. If Google changes
  the feed's XML shape or blocks the request, this returns a 502 rather
  than fabricated headlines.
- Untested against the live endpoint from this sandbox (network
  allowlist blocks it here) — the XML parsing was written against Google
  News RSS's documented/observed <item><title>/<pubDate> structure.
- Only pulls the 4 most relevant/recent items per query to keep the
  dashboard feed short; adjust MAX_ITEMS if you want more.
- For a production deployment with an SLA, swap this for a licensed news
  API (e.g. NewsAPI.org, GNews) — same response shape, just change
  fetch_headlines()'s internals.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from xml.etree import ElementTree

import httpx
from fastapi import APIRouter, HTTPException, Query, status

router = APIRouter(tags=["News"])
logger = logging.getLogger("news")

RSS_URL = "https://news.google.com/rss/search"
REQUEST_TIMEOUT = 15.0
MAX_ITEMS = 4
DEFAULT_QUERY = "Assam flood"


def _relative_time(pub_date: str) -> str:
    try:
        dt = parsedate_to_datetime(pub_date)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return "recently"

    delta = datetime.now(timezone.utc) - dt
    hours = int(delta.total_seconds() // 3600)
    if hours < 1:
        return "just now"
    if hours < 24:
        return f"{hours}h ago"
    return f"{hours // 24}d ago"


async def fetch_headlines(query: str) -> list[dict]:
    params = {"q": query, "hl": "en-IN", "gl": "IN", "ceid": "IN:en"}
    try:
        async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT, headers={"User-Agent": "flood-risk-dashboard/1.0"}) as client:
            resp = await client.get(RSS_URL, params=params)
            resp.raise_for_status()
    except httpx.HTTPError as exc:
        logger.error("Google News RSS request failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach the news provider. Try again shortly.",
        ) from exc

    try:
        root = ElementTree.fromstring(resp.text)
    except ElementTree.ParseError as exc:
        logger.error("Google News RSS returned malformed XML: %s", exc)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="News provider returned malformed XML.") from exc

    items = []
    for i, item in enumerate(root.findall(".//item")[:MAX_ITEMS]):
        title = item.findtext("title") or ""
        pub_date = item.findtext("pubDate") or ""
        link = item.findtext("link") or ""
        items.append({"id": i + 1, "title": title, "time": _relative_time(pub_date), "url": link})
    return items


@router.get("/news")
async def news_feed(q: str = Query(DEFAULT_QUERY)):
    """Real, live headlines for the given query (defaults to Assam flood news)."""
    return await fetch_headlines(q)
