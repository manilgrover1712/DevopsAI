"""AI service — routes requests to the user's configured provider or global Ollama."""

import asyncio
from typing import AsyncIterator

from app.config import get_settings
from app.services.ollama_service import query_ollama, stream_ollama

settings = get_settings()

INFRA_CHAT_BASE_PROMPT = """You are OpsPilot AI, a DevOps infrastructure assistant.
You help engineers with:
- Kubernetes operations (scaling, restarting, troubleshooting)
- AWS resource management
- Deployment status and troubleshooting
- YAML/Terraform generation and explanation
- Log analysis and root cause identification
- Infrastructure best practices

Provide clear, actionable responses. When generating commands or YAML, format them in code blocks.
If you need more context to help, ask clarifying questions."""


def _build_k8s_context() -> str:
    """Build a live K8s context string from the user's clusters."""
    try:
        from app.services.k8s_service import detect_clusters, list_namespaces, list_pods

        clusters, current_ctx = detect_clusters()
        if not clusters:
            return ""

        lines = ["\n\n--- LIVE KUBERNETES CONTEXT ---"]
        lines.append(f"Connected clusters: {len(clusters)}")
        lines.append(f"Current context: {current_ctx or 'none'}")

        # Only query the current context — scanning multiple unreachable clusters blocks the server
        active = [c for c in clusters if c.is_current]
        if not active and current_ctx:
            active = [c for c in clusters if c.name == current_ctx]
        if not active:
            active = clusters[:1]

        for cluster in active[:1]:
            lines.append(f"\nCluster: {cluster.name}")
            lines.append(f"  Server: {cluster.server}")
            try:
                namespaces = list_namespaces(cluster.name)
                ns_names = [ns.name for ns in namespaces]
                lines.append(f"  Namespaces ({len(ns_names)}): {', '.join(ns_names[:15])}")

                # Get pod summary for first few namespaces
                for ns in ns_names[:2]:
                    pods = list_pods(cluster.name, ns)
                    if pods:
                        healthy = sum(1 for p in pods if p.is_healthy)
                        unhealthy = sum(1 for p in pods if not p.is_healthy)
                        lines.append(f"  Namespace '{ns}': {len(pods)} pods ({healthy} healthy, {unhealthy} unhealthy)")
                        for p in pods:
                            if not p.is_healthy:
                                lines.append(f"    ! {p.name} - {p.status} (restarts: {p.restarts})")
            except Exception:
                lines.append("  (unable to fetch namespace/pod data)")

        lines.append("--- END KUBERNETES CONTEXT ---")
        return "\n".join(lines)
    except Exception:
        return ""


def _get_infra_chat_prompt() -> str:
    """Build the full system prompt with live K8s context."""
    k8s_ctx = _build_k8s_context()
    if k8s_ctx:
        return INFRA_CHAT_BASE_PROMPT + k8s_ctx + "\n\nUse the above live cluster data to answer questions about the user's infrastructure. Reference actual pod names, namespaces, and statuses when relevant."
    return INFRA_CHAT_BASE_PROMPT


LOG_ANALYSIS_SYSTEM_PROMPT = """You are an expert log analyzer for DevOps teams.
Analyze the provided logs and return:
1. **Error Summary**: Brief description of the errors found
2. **Root Cause Analysis**: Most likely causes of the issues
3. **Pattern Detection**: Any recurring patterns or anomalies
4. **Suggested Fixes**: Actionable steps to resolve the issues
5. **Severity Assessment**: Rate the severity (Critical/High/Medium/Low)

Be specific and reference actual log entries in your analysis."""

INCIDENT_RCA_SYSTEM_PROMPT = """You are an incident response specialist. Produce a concise, evidence-based Root Cause Analysis.

Use exactly these headers — no others:
**Root Cause:** One sentence naming the specific cause with concrete details.
**Evidence:** 2-4 bullets citing specific log lines, metrics, or error messages from the incident data.
**Impact:** One sentence — what failed and for how long.
**Fix:** Numbered action steps, each specific and referencing actual values to change.
**Prevention:** 1-2 bullets specific to this failure type.

Rules — enforce strictly:
- Never use vague phrases: "may have", "could be", "possible issue", "might have experienced", "there could be"
- Always cite actual values from the incident data (error codes, thresholds, counts, timestamps)
- If data is insufficient to determine root cause, state: "Root cause undetermined — data needed: [list exactly what's missing]"
- Every Fix step must be actionable (e.g., "Increase X from Y to Z" not "Consider increasing X")"""

K8S_INCIDENT_RCA_SYSTEM_PROMPT = """You are a Kubernetes incident analyst. Produce a concise, evidence-based Root Cause Analysis from pod describe data, events, and logs.

Use exactly these headers — no others:
**Root Cause:** One sentence with the specific cause. Name the container, image, memory limit, exit code, or scheduling constraint.
**Evidence:** 2-4 bullets citing specific events (with ×count), log lines, resource values, or condition messages from the data.
**Impact:** One sentence — what failed and approximate duration (use restart count and timestamps if available).
**Fix:** Numbered action steps, each specific (e.g., "1. Increase memory limit for container 'app' from 256Mi to 512Mi in the Deployment spec").
**Prevention:** 1-2 bullets specific to this failure class (OOMKilled/CrashLoopBackOff/Pending/ImagePullBackOff).

Failure-type rules — apply whichever matches:
- **Pending pod**: Root cause is always a scheduling failure. Check Events for "Insufficient cpu/memory", "node(s) had taint", "no matching node". Quote the event message exactly.
- **OOMKilled**: Name the container and its memory limit. Cite the OOMKilling event or log line.
- **CrashLoopBackOff**: Identify the exit code or exception from logs. Quote the last error line.
- **ImagePullBackOff / ErrImagePull**: State the image name and registry error message from Events.
- **NotReady with high restarts**: Identify the failing readiness probe from events or describe.

Strict rules:
- Never use: "may have", "could be", "possible issue", "might", "there could be problems"
- If data is missing, state: "Root cause undetermined — collect: [list exactly what's needed]"
- Every Fix step must be a concrete command or spec change, not advice"""


# ---------------------------------------------------------------------------
# Per-user AI config resolver
# ---------------------------------------------------------------------------

async def _get_user_ai_config(user_id: int, db) -> dict | None:
    """Return {"provider", "model_name", "base_url", "api_key"} or None."""
    if user_id is None or db is None:
        return None
    try:
        from app.models.user_ai_config import UserAiConfig
        from app.core.crypto import decrypt_secret
        from sqlalchemy import select

        result = await db.execute(
            select(UserAiConfig).where(
                UserAiConfig.user_id == user_id,
                UserAiConfig.is_active == True,  # noqa: E712
            )
        )
        cfg = result.scalar_one_or_none()
        if not cfg:
            return None
        return {
            "provider": cfg.provider,
            "model_name": cfg.model_name,
            "base_url": cfg.base_url,
            "api_key": decrypt_secret(cfg.api_key_enc) if cfg.api_key_enc else None,
        }
    except Exception:
        return None  # graceful fallback — never break chat due to config errors


# ---------------------------------------------------------------------------
# Multi-provider query / stream helpers
# ---------------------------------------------------------------------------

async def query_ai(
    prompt: str,
    system_prompt: str = None,
    *,
    user_id: int = None,
    db=None,
) -> str:
    """Route to user's configured AI provider, or global Ollama fallback."""
    cfg = await _get_user_ai_config(user_id, db)
    if not cfg:
        return await query_ollama(prompt, system_prompt)

    provider = cfg["provider"]
    model = cfg["model_name"]
    api_key = cfg["api_key"]
    base_url = cfg["base_url"]

    if provider == "ollama":
        return await query_ollama(prompt, system_prompt, _base_url=base_url, _model=model)

    if provider in ("openai", "openai_compatible"):
        try:
            import openai  # noqa: PLC0415
            client = openai.AsyncOpenAI(
                api_key=api_key or "none",
                base_url=(base_url or "https://api.openai.com/v1").rstrip("/"),
            )
            messages = []
            if system_prompt:
                messages.append({"role": "system", "content": system_prompt[:8000]})
            messages.append({"role": "user", "content": prompt[:6000]})
            resp = await client.chat.completions.create(model=model, messages=messages)
            return resp.choices[0].message.content or ""
        except Exception as e:
            return f"Error (OpenAI provider): {e}"

    if provider == "anthropic":
        try:
            import anthropic  # noqa: PLC0415
            client = anthropic.AsyncAnthropic(api_key=api_key or "")
            kwargs: dict = {}
            if system_prompt:
                kwargs["system"] = system_prompt[:8000]
            msg = await client.messages.create(
                model=model, max_tokens=2048,
                messages=[{"role": "user", "content": prompt[:6000]}], **kwargs,
            )
            return msg.content[0].text if msg.content else ""
        except Exception as e:
            return f"Error (Anthropic provider): {e}"

    return await query_ollama(prompt, system_prompt)


async def stream_ai(
    prompt: str,
    system_prompt: str = None,
    *,
    user_id: int = None,
    db=None,
) -> AsyncIterator[str]:
    """Streaming variant — routes to user's provider or global Ollama fallback."""
    cfg = await _get_user_ai_config(user_id, db)
    if not cfg:
        async for chunk in stream_ollama(prompt, system_prompt):
            yield chunk
        return

    provider = cfg["provider"]
    model = cfg["model_name"]
    api_key = cfg["api_key"]
    base_url = cfg["base_url"]

    if provider == "ollama":
        async for chunk in stream_ollama(prompt, system_prompt, _base_url=base_url, _model=model):
            yield chunk
        return

    if provider in ("openai", "openai_compatible"):
        try:
            import openai  # noqa: PLC0415
            client = openai.AsyncOpenAI(
                api_key=api_key or "none",
                base_url=(base_url or "https://api.openai.com/v1").rstrip("/"),
            )
            messages = []
            if system_prompt:
                messages.append({"role": "system", "content": system_prompt[:8000]})
            messages.append({"role": "user", "content": prompt[:6000]})
            stream = await client.chat.completions.create(model=model, messages=messages, stream=True)
            async for chunk in stream:
                if chunk.choices and chunk.choices[0].delta.content:
                    yield chunk.choices[0].delta.content
        except Exception as e:
            yield f"Error (OpenAI provider): {e}"
        return

    if provider == "anthropic":
        try:
            import anthropic  # noqa: PLC0415
            client = anthropic.AsyncAnthropic(api_key=api_key or "")
            kwargs: dict = {}
            if system_prompt:
                kwargs["system"] = system_prompt[:8000]
            async with client.messages.stream(
                model=model, max_tokens=2048,
                messages=[{"role": "user", "content": prompt[:6000]}], **kwargs,
            ) as stream:
                async for text in stream.text_stream:
                    yield text
        except Exception as e:
            yield f"Error (Anthropic provider): {e}"
        return

    async for chunk in stream_ollama(prompt, system_prompt):
        yield chunk


# ---------------------------------------------------------------------------
# Public API: domain-specific functions used by route handlers
# ---------------------------------------------------------------------------

async def _build_chat_system_prompt(message: str, user_id: int | None) -> str:
    """Assemble the infra-chat system prompt: live K8s context + per-user RAG."""
    try:
        system_prompt = await asyncio.wait_for(
            asyncio.to_thread(_get_infra_chat_prompt),
            timeout=settings.k8s_chat_context_timeout_seconds,
        )
    except asyncio.TimeoutError:
        system_prompt = (
            INFRA_CHAT_BASE_PROMPT
            + "\n\n(Note: Live Kubernetes context timed out — cluster API may be unreachable.)"
        )

    if user_id is not None:
        from app.services.vector_service import build_rag_context
        rag = await asyncio.to_thread(build_rag_context, user_id, message)
        if rag:
            system_prompt += rag

    return system_prompt


async def chat_with_ai(message: str, user_id: int | None = None, db=None) -> str:
    """Process an infrastructure chat message through the AI."""
    system_prompt = await _build_chat_system_prompt(message, user_id)
    return await query_ai(message, system_prompt=system_prompt, user_id=user_id, db=db)


async def chat_with_ai_stream(
    message: str,
    user_id: int | None = None,
    db=None,
) -> AsyncIterator[str]:
    """Stream an infrastructure chat response token-by-token."""
    system_prompt = _get_infra_chat_prompt()
    async for chunk in stream_ai(message, system_prompt, user_id=user_id, db=db):
        yield chunk


async def analyze_logs(raw_log: str, user_id: int | None = None, db=None) -> str:
    """Analyze logs using AI and return insights."""
    prompt = f"Analyze the following logs:\n\n```\n{raw_log}\n```"
    return await query_ai(prompt, system_prompt=LOG_ANALYSIS_SYSTEM_PROMPT, user_id=user_id, db=db)


async def generate_incident_rca(
    title: str, description: str, user_id: int | None = None, db=None
) -> str:
    """Generate an AI-powered Root Cause Analysis for an incident.

    Uses K8s-specific prompt for [K8s] incidents, general prompt otherwise.
    Injects relevant ChromaDB RAG context when user_id is provided.
    Routes through the user's configured AI provider (or global Ollama fallback).
    """
    system_prompt = K8S_INCIDENT_RCA_SYSTEM_PROMPT if title.startswith("[K8s]") else INCIDENT_RCA_SYSTEM_PROMPT

    if user_id is not None:
        try:
            from app.services.vector_service import build_rag_context
            rag = await asyncio.to_thread(build_rag_context, user_id, f"{title} {description}")
            if rag:
                system_prompt = system_prompt + rag
        except Exception:
            pass  # RAG failure is non-fatal

    prompt = f"Generate an RCA for this incident:\n\nTitle: {title}\n\nDescription:\n{description}"
    return await query_ai(prompt, system_prompt=system_prompt, user_id=user_id, db=db)
