from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class CostScanRequest(BaseModel):
    profile_name: Optional[str] = None
    credential_id: Optional[int] = None
    region: str = "us-east-1"
    async_scan: bool = False


class CostProfileSummary(BaseModel):
    profile_name: str
    findings_count: int
    total_potential_savings: float
    total_estimated_monthly_cost: float


class CostReportResponse(BaseModel):
    id: int
    user_id: int
    aws_profile: Optional[str] = None
    service: str
    resource_id: Optional[str] = None
    resource_type: Optional[str] = None
    region: Optional[str] = None
    finding_type: Optional[str] = None
    estimated_monthly_cost: Optional[float] = None
    optimization_recommendation: Optional[str] = None
    savings_estimate: Optional[float] = None
    created_at: datetime

    class Config:
        from_attributes = True


class CostSummary(BaseModel):
    total_findings: int
    total_estimated_monthly_cost: float
    total_potential_savings: float
    by_service: dict[str, int] = Field(default_factory=dict)
    by_profile: List[CostProfileSummary] = Field(default_factory=list)


class CostScanResponse(BaseModel):
    scan_id: str
    status: str
    findings_count: int = 0
    summary: Optional[CostSummary] = None
    reports: List[CostReportResponse] = Field(default_factory=list)
    message: Optional[str] = None
    unchanged: bool = Field(
        default=False,
        description="True when this scan matched stored findings for the profile — no rows were written.",
    )


class CostReportsResetResponse(BaseModel):
    deleted: int


class CostExplorerRequest(BaseModel):
    profile_name: Optional[str] = None
    credential_id: Optional[int] = None
    region: str = "us-east-1"
    days: int = Field(default=30, ge=7, le=365)
    include_rightsizing: bool = True
    include_forecast: bool = True


class ServiceCostItem(BaseModel):
    service: str
    amount: float
    unit: str = "USD"
    percent_of_total: float = 0.0


class RightsizingItem(BaseModel):
    instance_id: str
    instance_name: str
    current_type: str
    recommended_type: str
    estimated_monthly_savings: float
    finding_reason: str
    region: str = ""


class CostExplorerResponse(BaseModel):
    period_start: str
    period_end: str
    total_spend: float
    currency: str = "USD"
    by_service: List[ServiceCostItem] = Field(default_factory=list)
    rightsizing: List[RightsizingItem] = Field(default_factory=list)
    forecast_next_month: Optional[float] = None
    error: Optional[str] = None
