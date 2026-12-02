"""Hermetic pytest fixtures using a temporary SQLite database.

Ensures tests never create or touch ``backend/floodguard.db``, rebinds the
application engine/session factory and ``get_db`` dependency, seeds reference
districts/stations/facilities and test accounts, and resets rate-limit state
between every test.
"""
from __future__ import annotations

import os
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import anyio
import pytest
from jose import jwt
from sqlalchemy import delete, select
from sqlalchemy.pool import NullPool

import backend
import backend.database as db_module
import backend.main as main_module
from backend.auth import create_access_token, hash_password
from backend.config import get_settings
from backend.database import Base, configure_database, get_db
from backend.main import app
from backend.models import (
    District,
    FloodEvent,
    Hospital,
    Shelter,
    Station,
    User,
    WaterLevelReading,
)
from backend.routers import admin as admin_router
from backend.routers import auth as auth_router
from backend.routers import predict as predict_router
from backend.seed import (
    DISTRICTS_SEED,
    FLOOD_EVENTS_SEED,
    HOSPITALS_SEED,
    SHELTERS_SEED,
)

FLOODGUARD_DB_PATH = Path(backend.__file__).resolve().parent / "floodguard.db"

_ADMIN_HASH = hash_password("admin123")
_USER_HASH = hash_password("user123")


async def _override_get_db():
    async with db_module.AsyncSessionLocal() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
        else:
            await session.commit()


async def _init_and_seed_temp_db() -> None:
    async with db_module.engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        migrate_fn = getattr(db_module, "run_startup_migrations_conn", None)
        if callable(migrate_fn):
            await migrate_fn(conn)

    async with db_module.AsyncSessionLocal() as session:
        now = datetime.now(timezone.utc)
        for d in DISTRICTS_SEED:
            district = District(
                id=d["id"],
                name=d["name"],
                lat=d["lat"],
                lng=d["lng"],
                river=d["river"],
                population=d["population"],
                elevation=d["elevation"],
            )
            session.add(district)
            await session.flush()

            station = Station(
                name=f"{d['name']} Gauge",
                district_id=d["id"],
                river=d["river"],
                basin="Brahmaputra",
                lat=d["lat"],
                lng=d["lng"],
                warning_level_m=float(d["waterLevel"]) * 0.9,
                danger_level_m=float(d["waterLevel"]) * 1.1,
                highest_flood_level_m=float(d["waterLevel"]) * 1.3,
            )
            session.add(station)
            await session.flush()

            session.add(
                WaterLevelReading(
                    station_id=station.id,
                    timestamp=now,
                    water_level_m=float(d["waterLevel"]),
                    rainfall_mm=float(d["rainfall"]),
                    trend="steady",
                )
            )

        for s in SHELTERS_SEED:
            session.add(Shelter(**s))
        for h in HOSPITALS_SEED:
            session.add(Hospital(**h))
        for e in FLOOD_EVENTS_SEED:
            session.add(FloodEvent(**e))

        session.add(
            User(
                username="admin",
                email="admin@floodguard.in",
                hashed_password=_ADMIN_HASH,
                role="admin",
            )
        )
        session.add(
            User(
                username="user",
                email="user@floodguard.in",
                hashed_password=_USER_HASH,
                role="user",
            )
        )
        await session.commit()


async def _reset_users_state() -> None:
    async with db_module.AsyncSessionLocal() as session:
        await session.execute(delete(User).where(User.username.notin_(["admin", "user"])))

        admin = (await session.execute(select(User).where(User.username == "admin"))).scalar_one_or_none()
        if admin is None:
            admin = User(
                username="admin",
                email="admin@floodguard.in",
                hashed_password=_ADMIN_HASH,
                role="admin",
            )
            session.add(admin)
        else:
            admin.email = "admin@floodguard.in"
            admin.hashed_password = _ADMIN_HASH
            admin.role = "admin"
            if hasattr(admin, "password_changed_at"):
                admin.password_changed_at = None

        user = (await session.execute(select(User).where(User.username == "user"))).scalar_one_or_none()
        if user is None:
            user = User(
                username="user",
                email="user@floodguard.in",
                hashed_password=_USER_HASH,
                role="user",
            )
            session.add(user)
        else:
            user.email = "user@floodguard.in"
            user.hashed_password = _USER_HASH
            user.role = "user"
            if hasattr(user, "password_changed_at"):
                user.password_changed_at = None

        await session.commit()


def _reset_rate_limiters() -> None:
    if hasattr(auth_router, "_ATTEMPTS"):
        auth_router._ATTEMPTS.clear()
    try:
        from backend import rate_limit as rate_limit_module

        reset_fn = getattr(rate_limit_module, "reset_rate_limiter", None)
        if callable(reset_fn):
            reset_fn()
    except ImportError:
        pass
    predict_reset = getattr(predict_router, "reset_rate_limiter", None)
    if callable(predict_reset):
        predict_reset()


@pytest.fixture(scope="session", autouse=True)
def hermetic_sqlite_session(tmp_path_factory: pytest.TempPathFactory):
    preexisting_stat = (
        (FLOODGUARD_DB_PATH.stat().st_mtime_ns, FLOODGUARD_DB_PATH.stat().st_size)
        if FLOODGUARD_DB_PATH.exists()
        else None
    )

    temp_dir = tmp_path_factory.mktemp("pytest_sqlite")
    temp_db_file = temp_dir / "pytest_floodpred.db"
    test_db_url = f"sqlite+aiosqlite:///{temp_db_file.as_posix()}"

    os.environ["DATABASE_URL"] = test_db_url
    settings = get_settings()
    settings.DATABASE_URL = test_db_url
    db_module.settings.DATABASE_URL = test_db_url

    test_engine = configure_database(test_db_url, poolclass=NullPool)
    if hasattr(main_module, "engine"):
        main_module.engine = test_engine
    if hasattr(admin_router, "AsyncSessionLocal"):
        admin_router.AsyncSessionLocal = db_module.AsyncSessionLocal

    app.dependency_overrides[get_db] = _override_get_db

    anyio.run(_init_and_seed_temp_db)

    yield {
        "db_path": temp_db_file,
        "db_url": test_db_url,
        "preexisting_stat": preexisting_stat,
    }

    app.dependency_overrides.pop(get_db, None)
    anyio.run(db_module.engine.dispose)


@pytest.fixture(autouse=True)
def isolate_each_test(hermetic_sqlite_session: dict[str, Any]):
    preexisting_stat = hermetic_sqlite_session["preexisting_stat"]

    def _assert_db_guard() -> None:
        active_url = str(db_module.engine.url).lower()
        assert "pytest" in active_url, f"Active engine URL is not a pytest temp DB: {active_url}"
        if preexisting_stat is None:
            assert not FLOODGUARD_DB_PATH.exists(), (
                f"Hermeticity violation: {FLOODGUARD_DB_PATH} was created during tests!"
            )
        else:
            assert FLOODGUARD_DB_PATH.exists(), (
                f"Hermeticity violation: pre-existing {FLOODGUARD_DB_PATH} was deleted!"
            )
            current_stat = (
                FLOODGUARD_DB_PATH.stat().st_mtime_ns,
                FLOODGUARD_DB_PATH.stat().st_size,
            )
            assert current_stat == preexisting_stat, (
                f"Hermeticity violation: {FLOODGUARD_DB_PATH} was modified during tests!"
            )

    _assert_db_guard()
    _reset_rate_limiters()
    anyio.run(_reset_users_state)

    yield

    _reset_rate_limiters()
    _assert_db_guard()


@pytest.fixture()
def make_token():
    settings = get_settings()

    def _make_token(
        username: str = "user",
        role: str = "user",
        typ: str | None = "access",
        expires_delta: timedelta | None = None,
        **extra_claims: Any,
    ) -> str:
        payload: dict[str, Any] = {"sub": username, "role": role, **extra_claims}
        if typ is None:
            expire = datetime.now(timezone.utc) + (
                expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
            )
            payload["exp"] = expire
            return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
        payload["typ"] = typ
        return create_access_token(payload, expires_delta=expires_delta)

    return _make_token


@pytest.fixture()
def create_random_user():
    def _create_random_user(role: str = "user") -> dict[str, Any]:
        username = f"rnd_{secrets.token_hex(4)}"
        email = f"{username}@example.com"
        password = secrets.token_urlsafe(16)
        hashed = hash_password(password)

        async def _insert() -> int:
            async with db_module.AsyncSessionLocal() as session:
                u = User(
                    username=username,
                    email=email,
                    hashed_password=hashed,
                    role=role,
                )
                session.add(u)
                await session.commit()
                await session.refresh(u)
                return u.id

        user_id = anyio.run(_insert)
        return {
            "id": user_id,
            "username": username,
            "email": email,
            "password": password,
            "role": role,
        }

    return _create_random_user
