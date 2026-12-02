"""SQLAlchemy async engine, session factory, declarative base, and startup migrations."""
from __future__ import annotations

from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncConnection,
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from backend.config import get_settings

settings = get_settings()


def _build_engine(database_url: str, **engine_kwargs: Any) -> AsyncEngine:
    connect_args = {"check_same_thread": False} if "sqlite" in database_url else {}
    return create_async_engine(
        database_url,
        echo=False,
        connect_args=connect_args,
        **engine_kwargs,
    )


engine: AsyncEngine = _build_engine(settings.DATABASE_URL)
AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


def configure_database(database_url: str, **engine_kwargs: Any) -> AsyncEngine:
    """Rebind module-level async engine and session factory to a new database URL."""
    global engine, AsyncSessionLocal
    engine = _build_engine(database_url, **engine_kwargs)
    AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    return engine


class Base(DeclarativeBase):
    """Shared declarative base for all ORM models."""
    pass


async def run_startup_migrations_conn(conn: AsyncConnection) -> None:
    """Idempotent schema and index migrations executed on an active connection."""
    dialect_name = conn.dialect.name
    if dialect_name == "sqlite":
        res = await conn.execute(text("PRAGMA table_info(users)"))
        columns = {row[1] for row in res.fetchall()}
        if columns and "password_changed_at" not in columns:
            await conn.execute(text("ALTER TABLE users ADD COLUMN password_changed_at DATETIME"))

        readings_res = await conn.execute(text("PRAGMA table_info(water_level_readings)"))
        if readings_res.fetchall():
            await conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_water_level_readings_timestamp "
                    "ON water_level_readings (timestamp)"
                )
            )
            await conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_water_level_readings_station_id_timestamp "
                    "ON water_level_readings (station_id, timestamp)"
                )
            )


async def run_startup_migrations(target_engine: AsyncEngine | None = None) -> None:
    """Run idempotent startup migrations against ``target_engine`` (or default ``engine``)."""
    active_engine = target_engine or engine
    async with active_engine.begin() as conn:
        await run_startup_migrations_conn(conn)


async def init_db(target_engine: AsyncEngine | None = None) -> None:
    """Create all ORM tables and apply idempotent startup migrations."""
    import backend.models as _models

    _ = _models
    active_engine = target_engine or engine
    async with active_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await run_startup_migrations_conn(conn)


async def get_db():
    """FastAPI dependency that yields an async session and closes it after use."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
        else:
            await session.commit()
