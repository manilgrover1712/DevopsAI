import httpx
from app.config import get_settings

settings = get_settings()


async def query_ollama(prompt: str, system_prompt: str = None) -> str:
    """Send a prompt to Ollama and return the response."""
    url = f"{settings.ollama_base_url}/api/generate"

    payload = {
        "model": settings.ollama_model,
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


async def check_ollama_health() -> bool:
    """Check if Ollama is reachable."""
    url = f"{settings.ollama_base_url}/api/tags"
    async with httpx.AsyncClient(timeout=5.0) as client:
        try:
            response = await client.get(url)
            return response.status_code == 200
        except Exception:
            return False
