import enum
from sqlalchemy import (
    Column, Integer, String, Text, Boolean, Enum,
    DateTime, ForeignKey, func,
)
from app.db.base import Base


class MonitorStatus(str, enum.Enum):
    UP = "up"
    DOWN = "down"
    DEGRADED = "degraded"
    UNKNOWN = "unknown"


class EndpointMonitor(Base):
    __tablename__ = "endpoint_monitors"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    url = Column(String(2048), nullable=False)
    check_interval_seconds = Column(Integer, default=300, nullable=False)
    enabled = Column(Boolean, default=True, nullable=False)
    # last check snapshot (denormalised for fast listing)
    last_checked_at = Column(DateTime(timezone=True), nullable=True)
    last_status = Column(Enum(MonitorStatus), default=MonitorStatus.UNKNOWN, nullable=False)
    last_response_time_ms = Column(Integer, nullable=True)
    last_cert_expiry_days = Column(Integer, nullable=True)
    last_error = Column(Text, nullable=True)
    open_incident_id = Column(Integer, ForeignKey("incidents.id"), nullable=True)
    project_id = Column(Integer, ForeignKey("monitor_projects.id", ondelete="SET NULL"), nullable=True, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class EndpointCheckResult(Base):
    __tablename__ = "endpoint_check_results"

    id = Column(Integer, primary_key=True, index=True)
    monitor_id = Column(
        Integer,
        ForeignKey("endpoint_monitors.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    checked_at = Column(DateTime(timezone=True), server_default=func.now())
    is_up = Column(Boolean, nullable=False)
    status_code = Column(Integer, nullable=True)
    response_time_ms = Column(Integer, nullable=True)
    cert_expiry_days = Column(Integer, nullable=True)
    error = Column(Text, nullable=True)
