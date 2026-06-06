from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from urllib.parse import urlparse
import ipaddress
import httpx
import time

from app.core.deps import get_current_user
from app.db.session import get_db
from app.core.crypto import encrypt_secret, decrypt_secret
from app.models.user import User
from app.models.user_ai_config import UserAiConfig
from app.schemas.ai_config import AiConfigCreate, AiConfigResponse

router = APIRouter(prefix="/ai-config", tags=["ai-config"])


def _validate_base_url(url: str) -> None:
    """Raise HTTPException 400 if url is not a safe http/https URL."""
    try:
        parsed = urlparse(url)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid base_url")
    if parsed.scheme not in ("http", "https"):
        raise HTTPException(status_code=400, detail="base_url must use http or https scheme")
    # Block private/link-local IPs to prevent SSRF (loopback allowed for local Ollama)
    host = parsed.hostname or ""
    try:
        addr = ipaddress.ip_address(host)
        if addr.is_private or addr.is_link_local:
            raise HTTPException(status_code=400, detail="base_url must not point to a private/internal address")
    except ValueError:
        pass  # hostname, not IP — allow it


def _to_response(config: UserAiConfig) -> AiConfigResponse:
    return AiConfigResponse(
        id=config.id,
        provider=config.provider,
        model_name=config.model_name,
        base_url=config.base_url,
        has_api_key=bool(config.api_key_enc),
        is_active=config.is_active,
        created_at=config.created_at,
    )


@router.get("", response_model=AiConfigResponse)
async def get_ai_config(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get the current user's AI model configuration."""
    result = await db.execute(
        select(UserAiConfig).where(UserAiConfig.user_id == current_user.id)
    )
    config = result.scalar_one_or_none()
    if not config:
        raise HTTPException(status_code=404, detail="No AI config set")
    return _to_response(config)


@router.put("", response_model=AiConfigResponse)
async def save_ai_config(
    data: AiConfigCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create or replace the current user's AI model configuration."""
    if data.base_url is not None:
        _validate_base_url(data.base_url)

    result = await db.execute(
        select(UserAiConfig).where(UserAiConfig.user_id == current_user.id)
    )
    config = result.scalar_one_or_none()

    # Determine encrypted key: explicit clear > new key > preserve existing
    if data.clear_api_key:
        enc_key = None
    elif data.api_key:
        try:
            enc_key = encrypt_secret(data.api_key)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
    else:
        enc_key = config.api_key_enc if config else None

    if config:
        config.provider = data.provider
        config.model_name = data.model_name
        config.base_url = data.base_url
        config.api_key_enc = enc_key
        config.is_active = True
    else:
        config = UserAiConfig(
            user_id=current_user.id,
            provider=data.provider,
            model_name=data.model_name,
            base_url=data.base_url,
            api_key_enc=enc_key,
        )
        db.add(config)

    await db.commit()
    await db.refresh(config)
    return _to_response(config)


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
async def delete_ai_config(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Remove the current user's AI config and revert to the global default."""
    result = await db.execute(
        select(UserAiConfig).where(UserAiConfig.user_id == current_user.id)
    )
    config = result.scalar_one_or_none()
    if config:
        await db.delete(config)
        await db.commit()


@router.post("/test")
async def test_ai_config(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Test connectivity for the current user's AI model configuration."""
    result = await db.execute(
        select(UserAiConfig).where(UserAiConfig.user_id == current_user.id)
    )
    config = result.scalar_one_or_none()
    if not config:
        raise HTTPException(status_code=404, detail="No AI config to test")

    if config.base_url:
        _validate_base_url(config.base_url)

    api_key: str | None = None
    if config.api_key_enc:
        try:
            api_key = decrypt_secret(config.api_key_enc)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))

    start = time.monotonic()

    try:
        if config.provider == "ollama":
            base_url = config.base_url or "http://localhost:11434"
            async with httpx.AsyncClient(timeout=10) as client:
                r = await client.get(f"{base_url}/api/tags")
                r.raise_for_status()
        elif config.provider in ("openai", "openai_compatible"):
            base_url = config.base_url or "https://api.openai.com/v1"
            headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
            async with httpx.AsyncClient(timeout=15) as client:
                r = await client.post(
                    f"{base_url}/chat/completions",
                    headers=headers,
                    json={
                        "model": config.model_name,
                        "messages": [{"role": "user", "content": "hi"}],
                        "max_tokens": 1,
                    },
                )
                r.raise_for_status()
        elif config.provider == "anthropic":
            headers = {
                "x-api-key": api_key or "",
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            }
            async with httpx.AsyncClient(timeout=15) as client:
                r = await client.post(
                    "https://api.anthropic.com/v1/messages",
                    headers=headers,
                    json={
                        "model": config.model_name,
                        "max_tokens": 1,
                        "messages": [{"role": "user", "content": "hi"}],
                    },
                )
                r.raise_for_status()
    except httpx.HTTPStatusError as e:
        raise HTTPException(
            status_code=400,
            detail=f"Connection failed: {e.response.status_code} {e.response.text[:200]}",
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Connection failed: {str(e)}")

    latency_ms = int((time.monotonic() - start) * 1000)
    return {
        "ok": True,
        "provider": config.provider,
        "model": config.model_name,
        "latency_ms": latency_ms,
    }
