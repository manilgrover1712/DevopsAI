from app.services.ollama_service import query_ollama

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

        for cluster in clusters[:3]:  # Limit to 3 clusters to keep prompt small
            lines.append(f"\nCluster: {cluster.name}")
            lines.append(f"  Server: {cluster.server}")
            try:
                namespaces = list_namespaces(cluster.name)
                ns_names = [ns.name for ns in namespaces]
                lines.append(f"  Namespaces ({len(ns_names)}): {', '.join(ns_names[:15])}")

                # Get pod summary for first few namespaces
                for ns in ns_names[:3]:
                    pods = list_pods(cluster.name, ns)
                    if pods:
                        healthy = sum(1 for p in pods if p.is_healthy)
                        unhealthy = sum(1 for p in pods if not p.is_healthy)
                        lines.append(f"  Namespace '{ns}': {len(pods)} pods ({healthy} healthy, {unhealthy} unhealthy)")
                        for p in pods:
                            if not p.is_healthy:
                                lines.append(f"    ⚠ {p.name} — {p.status} (restarts: {p.restarts})")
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

INCIDENT_RCA_SYSTEM_PROMPT = """You are an incident response specialist.
Given the incident details, generate a Root Cause Analysis (RCA) that includes:
1. **Incident Summary**: What happened
2. **Timeline**: Sequence of events
3. **Root Cause**: What caused the incident
4. **Impact**: What was affected
5. **Resolution**: Steps taken or recommended to resolve
6. **Prevention**: How to prevent recurrence

Be thorough but concise."""


async def chat_with_ai(message: str) -> str:
    """Process an infrastructure chat message through the AI."""
    return await query_ollama(message, system_prompt=_get_infra_chat_prompt())


async def analyze_logs(raw_log: str) -> str:
    """Analyze logs using AI and return insights."""
    prompt = f"Analyze the following logs:\n\n```\n{raw_log}\n```"
    return await query_ollama(prompt, system_prompt=LOG_ANALYSIS_SYSTEM_PROMPT)


async def generate_incident_rca(title: str, description: str) -> str:
    """Generate an AI-powered Root Cause Analysis for an incident."""
    prompt = f"Generate an RCA for this incident:\n\nTitle: {title}\nDescription: {description}"
    return await query_ollama(prompt, system_prompt=INCIDENT_RCA_SYSTEM_PROMPT)
