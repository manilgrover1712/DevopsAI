import httpx
from typing import AsyncIterator, Optional

from app.config import get_settings

settings = get_settings()


async def query_ollama(
    prompt: str,
    system_prompt: str = None,
    *,
    _base_url: str = None,
    _model: str = None,
) -> str:
    """Send a prompt to Ollama and return the response."""
    base_url = _base_url or settings.ollama_base_url
    model = _model or settings.ollama_model
    url = f"{base_url}/api/generate"

    payload: dict = {
        "model": model,
        "prompt": prompt,
        "stream": False,
    }

    if system_prompt:
        payload["system"] = system_prompt

    timeout = httpx.Timeout(timeout=300.0, connect=10.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        try:
            response = await client.post(url, json=payload)
            response.raise_for_status()
            data = response.json()
            return data.get("response", "No response generated.")
        except httpx.ConnectError:
            return "Error: Cannot connect to Ollama. Make sure Ollama is running."
        except httpx.ReadTimeout:
            return "Error: AI model took too long to respond. The model may still be loading — please try again."
        except httpx.HTTPStatusError as e:
            return f"Error: Ollama returned status {e.response.status_code}"
        except Exception as e:
            return f"Error: {str(e)}"


async def stream_ollama(
    prompt: str,
    system_prompt: str = None,
    *,
    _base_url: str = None,
    _model: str = None,
) -> AsyncIterator[str]:
    """Stream a prompt to Ollama, yielding response text chunks as they arrive.

    Ollama's /api/generate with stream=True emits newline-delimited JSON objects,
    each shaped like {"response": "<token>", "done": false}.
    """
    import json

    base_url = _base_url or settings.ollama_base_url
    model = _model or settings.ollama_model
    url = f"{base_url}/api/generate"

    payload: dict = {
        "model": model,
        "prompt": prompt,
        "stream": True,
    }

    if system_prompt:
        payload["system"] = system_prompt

    timeout = httpx.Timeout(timeout=300.0, connect=10.0)
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            async with client.stream("POST", url, json=payload) as response:
                response.raise_for_status()
                async for line in response.aiter_lines():
                    if not line.strip():
                        continue
                    try:
                        data = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    chunk = data.get("response")
                    if chunk:
                        yield chunk
                    if data.get("done"):
                        return
    except httpx.ConnectError:
        yield "Error: Cannot connect to Ollama. Make sure Ollama is running."
    except httpx.ReadTimeout:
        yield "Error: AI model took too long to respond. The model may still be loading — please try again."
    except httpx.HTTPStatusError as e:
        yield f"Error: Ollama returned status {e.response.status_code}"
    except Exception as e:
        yield f"Error: {str(e)}"


async def check_ollama_health() -> bool:
    """Check if Ollama is reachable."""
    url = f"{settings.ollama_base_url}/api/tags"
    async with httpx.AsyncClient(timeout=5.0) as client:
        try:
            response = await client.get(url)
            return response.status_code == 200
        except Exception:
            return False
