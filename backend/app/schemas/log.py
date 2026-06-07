from pydantic import BaseModel
from datetime import datetime
from typing import Optional
from app.models.log import LogSeverity, LogSource


class LogUpload(BaseModel):
    raw_log: str
    source: LogSource = LogSource.APPLICATION
    severity: LogSeverity = LogSeverity.INFO
    filename: Optional[str] = None


class LogAnalyzeRequest(BaseModel):
    log_id: int


class LogResponse(BaseModel):
    id: int
    source: LogSource
    severity: LogSeverity
    raw_log: str
    ai_analysis: Optional[str]
    filename: Optional[str]
    timestamp: datetime

    class Config:
        from_attributes = True


class LogStatsResponse(BaseModel):
    total: int
    analyzed: int
    errors_and_criticals: int
    this_week: int
    by_severity: dict[str, int]
    by_source: dict[str, int]
