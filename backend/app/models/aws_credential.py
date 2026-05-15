from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime, ForeignKey, func
from app.db.base import Base


class AwsCredential(Base):
    __tablename__ = "aws_credentials"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    profile_name = Column(String, nullable=False)
    aws_access_key_id = Column(String, nullable=False)
    aws_secret_access_key = Column(Text, nullable=False)
    aws_session_token = Column(Text, nullable=True)
    region = Column(String, default="us-east-1", nullable=False)
    is_active = Column(Boolean, default=True)
    is_verified = Column(Boolean, default=False)
    source = Column(String, default="manual")  # "manual" or "detected"
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
