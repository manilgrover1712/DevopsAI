from pydantic import BaseModel
from typing import List, Optional
from app.schemas.incident import IncidentResponse


class DashboardSummary(BaseModel):
    total_incidents: int
    open_incidents: int
    resolved_incidents: int
    total_logs_analyzed: int
    recent_incidents: List[IncidentResponse]
