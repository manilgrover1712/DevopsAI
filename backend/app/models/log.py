import enum
from sqlalchemy import Column, Integer, String, Text, Enum, DateTime, func, ForeignKey
from app.db.base import Base


class LogSeverity(str, enum.Enum):
    DEBUG = "debug"
    INFO = "info"
    WARNING = "warning"
    ERROR = "error"
    CRITICAL = "critical"


class LogSource(str, enum.Enum):
    KUBERNETES = "kubernetes"
    DOCKER = "docker"
    CLOUDWATCH = "cloudwatch"
    APPLICATION = "application"
    LOKI = "loki"
    ELK = "elk"


class LogEntry(Base):
    __tablename__ = "logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    source = Column(Enum(LogSource), default=LogSource.APPLICATION, nullable=False)
    severity = Column(Enum(LogSeverity), default=LogSeverity.INFO, nullable=False)
    raw_log = Column(Text, nullable=False)
    ai_analysis = Column(Text, nullable=True)
    filename = Column(String, nullable=True)
    timestamp = Column(DateTime(timezone=True), server_default=func.now())
    created_at = Column(DateTime(timezone=True), server_default=func.now())
