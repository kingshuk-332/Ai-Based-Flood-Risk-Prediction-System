"""SQLAlchemy async engine, session factory, and declarative base."""
from __future__ import annotations

from typing import Any

from sqlalchemy.ext.asyncio import (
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
