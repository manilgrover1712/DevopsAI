from pydantic import BaseModel
from datetime import datetime
from typing import Optional
from app.schemas.tools import ActionPlan


class ChatRequest(BaseModel):
    message: str
    confirm_action: bool = False
    action_token: Optional[str] = None


class ChatResponse(BaseModel):
    id: int
    message: str
    response: str
    timestamp: datetime
    proposed_action: Optional[ActionPlan] = None

    class Config:
        from_attributes = True


class ChatHistoryResponse(BaseModel):
    id: int
    message: str
    response: Optional[str]
    timestamp: datetime

    class Config:
        from_attributes = True
