from __future__ import annotations

from pydantic import BaseModel, Field
from typing import Any, Dict, Optional, Literal


ActionType = Literal[
    "k8s_scale_deployment",
    "k8s_restart_deployment",
    "k8s_get_pod_logs",
    "k8s_list_unhealthy_pods",
    "incident_create",
    "incident_list",
    "incident_resolve",
]


class ProposedAction(BaseModel):
    type: ActionType
    title: str
    description: str
    cluster: Optional[str] = None
    namespace: str = "default"
    params: Dict[str, Any] = Field(default_factory=dict)
    requires_confirmation: bool = True


class ActionPlan(BaseModel):
    action_token: str
    action: ProposedAction
    plan_md: str

