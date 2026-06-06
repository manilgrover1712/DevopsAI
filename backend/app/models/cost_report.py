from sqlalchemy import Column, Integer, String, Text, Float, DateTime, ForeignKey, func
from app.db.base import Base


class CostReport(Base):
    __tablename__ = "cost_reports"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    scan_id = Column(String, nullable=True, index=True)
    aws_profile = Column(String, nullable=True, index=True)
    service = Column(String, nullable=False)
    resource_id = Column(String, nullable=True)
    resource_type = Column(String, nullable=True)
    region = Column(String, nullable=True)
    finding_type = Column(String, nullable=True)
    estimated_monthly_cost = Column(Float, nullable=True)
    optimization_recommendation = Column(Text, nullable=True)
    savings_estimate = Column(Float, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
