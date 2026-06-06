from pydantic import BaseModel
from typing import List, Optional
from app.schemas.incident import IncidentResponse
from app.schemas.kubernetes import K8sDashboardSummary
from app.schemas.cost import CostProfileSummary


class DashboardSummary(BaseModel):
    total_incidents: int
    open_incidents: int
    resolved_incidents: int
    total_logs_analyzed: int
    cost_findings: int = 0
    potential_monthly_savings: float = 0.0
    cost_by_profile: List[CostProfileSummary] = []
    kubernetes: Optional[K8sDashboardSummary] = None
    recent_incidents: List[IncidentResponse]
