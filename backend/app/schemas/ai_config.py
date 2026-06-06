from __future__ import annotations
from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, field_validator


class AiConfigCreate(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    provider: Literal["ollama", "openai", "anthropic", "openai_compatible"]
    model_name: str
    base_url: Optional[str] = None
    api_key: Optional[str] = None  # plaintext in, encrypted at rest
    clear_api_key: bool = False  # explicitly set True to remove existing key

    @field_validator("model_name")
    @classmethod
    def model_name_nonempty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("model_name cannot be empty")
        return v.strip()


class AiConfigResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, protected_namespaces=())

    id: int
    provider: str
    model_name: str
    base_url: Optional[str]
    has_api_key: bool
    is_active: bool
    created_at: datetime
