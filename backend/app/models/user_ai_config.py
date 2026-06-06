from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime, ForeignKey, func
from app.db.base import Base


class UserAiConfig(Base):
    __tablename__ = "user_ai_configs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, unique=True, index=True)
    provider = Column(String, nullable=False)  # ollama | openai | anthropic | openai_compatible
    model_name = Column(String, nullable=False)
    base_url = Column(String, nullable=True)
    api_key_enc = Column(Text, nullable=True)  # Fernet-encrypted API key
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
