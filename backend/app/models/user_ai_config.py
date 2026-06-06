"""ORM model for per-user AI provider configuration."""

from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.db.base import Base


class UserAiConfig(Base):
    """Stores a user's preferred AI provider credentials and settings.

    Only one active config per user is expected (is_active=True).
    Providers: "ollama", "openai", "openai_compatible", "anthropic"
    """

    __tablename__ = "user_ai_configs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)

    # Which provider to use
    provider = Column(String(64), nullable=False, default="ollama")

    # Model name (e.g. "gpt-4o", "claude-3-5-sonnet-20241022", "phi3:mini")
    model_name = Column(String(128), nullable=False)

    # Optional: custom base URL for Ollama or OpenAI-compatible endpoints
    base_url = Column(String(512), nullable=True)

    # Encrypted API key (may be null for Ollama or local models)
    api_key_enc = Column(Text, nullable=True)

    # Whether this config is the active one for the user
    is_active = Column(Boolean, nullable=False, default=True)

    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="ai_configs")
