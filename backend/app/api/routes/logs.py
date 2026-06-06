from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
from app.db.session import get_db
from app.models.user import User
from app.models.log import LogEntry
from app.models.log import LogSeverity, LogSource
from app.schemas.log import LogUpload, LogResponse, LogAnalyzeRequest
from app.core.deps import get_current_user
from app.services.ai_service import analyze_logs

router = APIRouter(prefix="/logs", tags=["Logs"])


@router.post("/upload", response_model=LogResponse, status_code=201)
async def upload_log(
    log_data: LogUpload,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    log_entry = LogEntry(
        user_id=current_user.id,
        source=log_data.source,
        severity=log_data.severity,
        raw_log=log_data.raw_log,
        filename=log_data.filename,
    )
    db.add(log_entry)
    await db.commit()
    await db.refresh(log_entry)
    return log_entry


@router.post("/upload-file", response_model=LogResponse, status_code=201)
async def upload_log_file(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    content = await file.read()
    raw_log = content.decode("utf-8", errors="replace")

    log_entry = LogEntry(
        user_id=current_user.id,
        source="application",
        severity="info",
        raw_log=raw_log,
        filename=file.filename,
    )
    db.add(log_entry)
    await db.commit()
    await db.refresh(log_entry)
    return log_entry


@router.post("/analyze", response_model=LogResponse)
async def analyze_log(
    request: LogAnalyzeRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(LogEntry).where(
            LogEntry.id == request.log_id,
            LogEntry.user_id == current_user.id,
        )
    )
    log_entry = result.scalar_one_or_none()

    if not log_entry:
        raise HTTPException(status_code=404, detail="Log entry not found")

    # Run AI analysis
    analysis = await analyze_logs(log_entry.raw_log, user_id=current_user.id, db=db)
    log_entry.ai_analysis = analysis
    await db.commit()
    await db.refresh(log_entry)

    return log_entry


@router.get("", response_model=List[LogResponse])
async def list_logs(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    source: LogSource | None = None,
    severity: LogSeverity | None = None,
    has_analysis: bool | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = select(LogEntry).where(LogEntry.user_id == current_user.id)
    if source:
        query = query.where(LogEntry.source == source)
    if severity:
        query = query.where(LogEntry.severity == severity)
    if has_analysis is True:
        query = query.where(LogEntry.ai_analysis.isnot(None))
    elif has_analysis is False:
        query = query.where(LogEntry.ai_analysis.is_(None))

    query = query.order_by(LogEntry.created_at.desc()).offset(offset).limit(limit)
    result = await db.execute(query)
    return result.scalars().all()
