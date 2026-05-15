from sqlalchemy import Column, Integer, String, Text, Float, DateTime, func
from app.db.base import Base


class CostReport(Base):
    __tablename__ = "cost_reports"

    id = Column(Integer, primary_key=True, index=True)
    service = Column(String, nullable=False)
    estimated_monthly_cost = Column(Float, nullable=True)
    optimization_recommendation = Column(Text, nullable=True)
    savings_estimate = Column(Float, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
