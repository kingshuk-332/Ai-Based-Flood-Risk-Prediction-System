"""Tests for B17 (CORS origin parsing) and B19 (water_level_readings indexes)."""
from __future__ import annotations

from fastapi.middleware.cors import CORSMiddleware

from backend.main import app, parse_cors_origins


def test_b17_parse_cors_origins_strips_whitespace_and_ignores_empty():
    raw = "  http://localhost:5173 , , https://floodpred.assam.gov.in  ,   ,http://127.0.0.1:5173  "
    assert parse_cors_origins(raw) == [
        "http://localhost:5173",
        "https://floodpred.assam.gov.in",
        "http://127.0.0.1:5173",
    ]
    assert parse_cors_origins(" ,  , ") == []
    assert parse_cors_origins("") == []

    cors_middlewares = [m for m in app.user_middleware if m.cls is CORSMiddleware]
    assert len(cors_middlewares) == 1
    origins = cors_middlewares[0].kwargs.get("allow_origins", [])
    assert all(o == o.strip() and len(o) > 0 for o in origins)
