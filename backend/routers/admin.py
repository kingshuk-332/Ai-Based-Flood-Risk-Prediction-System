"""Admin-only endpoints — user management and system configuration.

Every route here is protected by require_admin: a non-admin (or unauthenticated)
caller gets 401/403, never the data.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select, delete
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from backend.auth import require_admin
from backend.database import get_db, AsyncSessionLocal
from backend.models.user import User
from backend.schemas.auth import UserResponse
from backend.scrapers import cwc_scraper, asdma_scraper

from backend.models.system_config import SystemConfig

router = APIRouter(prefix="/admin", tags=["Admin"])
logger = logging.getLogger("routers.admin")

# Basic audit trail — every admin action lands in the standard app log
# (stdout by default; redirect to a file/log aggregator in production).
audit_log = logging.getLogger("audit")
audit_log.setLevel(logging.INFO)
if not audit_log.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(asctime)s [AUDIT] %(message)s"))
    audit_log.addHandler(_handler)


@router.get("/users", response_model=list[UserResponse])
async def list_users(
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    result = await db.execute(select(User).order_by(User.id))
    users = result.scalars().all()
    return [UserResponse(id=u.id, username=u.username, email=u.email, role=u.role) for u in users]


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_user(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    if user_id == admin.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You can't remove your own account")

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    await db.execute(delete(User).where(User.id == user_id))
    await db.flush()
    audit_log.info(f"admin={admin.username} action=delete_user target_user_id={user_id} target_username={user.username}")


# ---------------------------------------------------------------------------
# System configuration (alert threshold) — persisted in SystemConfig table.
# ---------------------------------------------------------------------------


class ThresholdUpdate(BaseModel):
    alert_threshold: int


async def _run_ingestion_job():
    """Runs both scrapers in a fresh DB session. Never raises past this point —
    failures land in _INGEST_STATE['error'] so the admin panel can show them,
    since this executes after the HTTP response has already been sent."""
    _INGEST_STATE["status"] = "running"
    _INGEST_STATE["error"] = None
    summary = {}
    try:
        async with AsyncSessionLocal() as db:
            try:
                summary["cwc"] = await cwc_scraper.ingest(db)
            except (cwc_scraper.ScraperError, OSError, ValueError, SQLAlchemyError) as exc:
                summary["cwc"] = {"error": str(exc)}
                logging.getLogger("scrapers.cwc").error("CWC ingest failed: %s", exc)
            try:
                summary["asdma"] = await asdma_scraper.ingest(db)
            except (asdma_scraper.ScraperError, OSError, ValueError, SQLAlchemyError) as exc:
                summary["asdma"] = {"error": str(exc)}
                logging.getLogger("scrapers.asdma").error("ASDMA ingest failed: %s", exc)
            await db.commit()
        _INGEST_STATE["status"] = "done"
    except (SQLAlchemyError, OSError, ValueError, RuntimeError, httpx.HTTPError) as exc:
        logger.exception("Admin background ingestion job failed: %s", exc)
        _INGEST_STATE["status"] = "failed"
        _INGEST_STATE["error"] = str(exc)
    finally:
        _INGEST_STATE["last_run"] = datetime.now(timezone.utc).isoformat()
        _INGEST_STATE["summary"] = summary


_INGEST_STATE: dict = {"status": "idle", "last_run": None, "summary": {}, "error": None}


@router.post("/ingest")
async def run_ingestion(background_tasks: BackgroundTasks, admin: User = Depends(require_admin)):
    if _INGEST_STATE["status"] == "running":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Ingestion already running")
    _INGEST_STATE["status"] = "queued"
    background_tasks.add_task(_run_ingestion_job)
    audit_log.info(f"admin={admin.username} action=trigger_ingestion")
    return {"status": "queued"}


@router.get("/ingest/status")
async def ingestion_status(_admin: User = Depends(require_admin)):
    return _INGEST_STATE


@router.get("/config")
async def get_config(db: AsyncSession = Depends(get_db), _admin: User = Depends(require_admin)):
    result = await db.execute(select(SystemConfig).where(SystemConfig.key == "alert_threshold"))
    config = result.scalar_one_or_none()
    if config:
        try:
            threshold_val = int(config.value)
        except (TypeError, ValueError):
            logger.warning("Stored alert_threshold %r is non-integer; defaulting to 65", config.value)
            threshold_val = 65
        return {
            "alert_threshold": threshold_val,
            "updated_at": config.updated_at.isoformat() if config.updated_at else None,
            "updated_by": config.updated_by,
        }
    return {"alert_threshold": 65, "updated_at": None, "updated_by": None}


@router.put("/config")
async def update_config(
    body: ThresholdUpdate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    if not (0 <= body.alert_threshold <= 100):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Threshold must be between 0 and 100")

    result = await db.execute(select(SystemConfig).where(SystemConfig.key == "alert_threshold"))
    config = result.scalar_one_or_none()
    now = datetime.now(timezone.utc)
    if config is None:
        config = SystemConfig(
            key="alert_threshold",
            value=str(body.alert_threshold),
            updated_at=now,
            updated_by=admin.username,
        )
        db.add(config)
    else:
        config.value = str(body.alert_threshold)
        config.updated_at = now
        config.updated_by = admin.username

    await db.flush()
    audit_log.info(f"admin={admin.username} action=update_threshold new_value={body.alert_threshold}")
    return {
        "alert_threshold": int(config.value),
        "updated_at": config.updated_at.isoformat() if config.updated_at else None,
        "updated_by": config.updated_by,
    }

