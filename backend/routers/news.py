"""News feed endpoint."""
from __future__ import annotations

from fastapi import APIRouter

router = APIRouter(tags=["News"])


@router.get("/news")
async def news_feed():
    """Return curated news items. In production, this would pull from an external API or CMS."""
    return [
        {"id": 1, "title": "IMD forecasts heavy rainfall across Upper Assam through the weekend", "time": "2h ago"},
        {"id": 2, "title": "Brahmaputra crosses danger mark at Nematighat", "time": "4h ago"},
        {"id": 3, "title": "State disaster response teams deployed to Majuli and Dhubri", "time": "7h ago"},
        {"id": 4, "title": "Relief camps opened in five districts as water levels rise", "time": "10h ago"},
    ]
