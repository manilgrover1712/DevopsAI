import enum
from sqlalchemy import Column, Integer, String, Enum, DateTime, JSON, func
from app.db.base import Base


class UserRole(str, enum.Enum):
    ADMIN = "admin"
    DEVOPS_ENGINEER = "devops_engineer"
    VIEWER = "viewer"
    SECURITY_TEAM = "security_team"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    username = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    full_name = Column(String, nullable=True)
    role = Column(Enum(UserRole), default=UserRole.VIEWER, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    permissions = Column(JSON, nullable=True, default=list)
