"""Tests for B17 (CORS origin parsing) and B19 (water_level_readings indexes)."""
from __future__ import annotations

import anyio
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine
from sqlalchemy.pool import NullPool

import backend.database as db_module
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


async def _get_indexed_column_tuples(target_engine: AsyncEngine, table_name: str) -> set[tuple[str, ...]]:
    async with target_engine.connect() as conn:
        idx_rows = (await conn.execute(text(f"PRAGMA index_list('{table_name}')"))).fetchall()
        col_tuples: set[tuple[str, ...]] = set()
        for idx_row in idx_rows:
            idx_name = idx_row[1]
            info_rows = (await conn.execute(text(f"PRAGMA index_info('{idx_name}')"))).fetchall()
            # Sort by seqno (idx_info[0]) and collect column names (idx_info[2])
            ordered_cols = tuple(r[2] for r in sorted(info_rows, key=lambda r: r[0]))
            if ordered_cols:
                col_tuples.add(ordered_cols)
        return col_tuples


def test_b19_water_level_readings_has_timestamp_and_composite_indexes(tmp_path):
    # 1. Active ORM-created database must have both indexes
    active_indexes = anyio.run(_get_indexed_column_tuples, db_module.engine, "water_level_readings")
    assert ("timestamp",) in active_indexes
    assert ("station_id", "timestamp") in active_indexes

    # 2. Legacy SQLite database lacking those indexes gets them via idempotent startup migration
    legacy_file = tmp_path / "pytest_legacy_readings.db"
    legacy_url = f"sqlite+aiosqlite:///{legacy_file.as_posix()}"

    async def _check_legacy() -> set[tuple[str, ...]]:
        eng = create_async_engine(
            legacy_url,
            connect_args={"check_same_thread": False},
            poolclass=NullPool,
        )
        try:
            async with eng.begin() as conn:
                await conn.execute(
                    text(
                        "CREATE TABLE water_level_readings ("
                        "id INTEGER PRIMARY KEY AUTOINCREMENT, "
                        "station_id INTEGER NOT NULL, "
                        "timestamp DATETIME NOT NULL"
                        ")"
                    )
                )
            await db_module.run_startup_migrations(eng)
            await db_module.run_startup_migrations(eng)
            return await _get_indexed_column_tuples(eng, "water_level_readings")
        finally:
            await eng.dispose()

    legacy_indexes = anyio.run(_check_legacy)
    assert ("timestamp",) in legacy_indexes
    assert ("station_id", "timestamp") in legacy_indexes
