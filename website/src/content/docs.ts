import type { Body } from "./prose";

export type Doc = {
  slug: string;
  title: string;
  description: string;
  section: string;
  body: Body;
};

export const docs: Doc[] = [
  {
    slug: "getting-started",
    title: "Getting started",
    description: "What OpsPilot AI is, how it's put together, and how to get access.",
    section: "Overview",
    body: [
      { type: "p", text: "**OpsPilot AI** is an AI copilot for DevOps. It connects to your Kubernetes clusters and AWS account and lets you operate them through natural language — while keeping a human in the loop for anything that changes state." },
      { type: "h2", text: "How it works" },
      { type: "p", text: "You chat with the assistant the way you'd talk to a teammate. For read-only questions (\"which pods are unhealthy?\") it answers directly. For actions (\"scale the api deployment to 5\") it proposes the exact change, waits for you to confirm, then executes — writing an audit-log entry every time." },
      { type: "ul", items: [
        "**Frontend** — a Next.js console for chat, Kubernetes, AWS, incidents, and monitoring.",
        "**Backend** — a FastAPI service that brokers every action and enforces RBAC.",
        "**AI** — a language model served by Ollama (self-hostable), with retrieval over your past ops Q&A.",
        "**Data** — PostgreSQL for system-of-record, Redis for the task queue, ChromaDB for retrieval.",
      ]},
      { type: "h2", text: "Getting access" },
      { type: "p", text: "OpsPilot is invite-only during the beta. [Request access](/request-access) and we'll send an invite with onboarding steps. The first administrator is bootstrapped on install; from there, admins invite the rest of the team." },
      { type: "h2", text: "Next steps" },
      { type: "ul", items: [
        "[Install OpsPilot](/docs/installation) with Docker Compose.",
        "[Connect a Kubernetes cluster](/docs/connect-kubernetes).",
        "[Connect AWS](/docs/connect-aws) for cost and IAM insight.",
        "[Use the AI assistant](/docs/ai-assistant) safely.",
      ]},
    ],
  },
  {
    slug: "installation",
    title: "Installation",
    description: "Run OpsPilot locally or self-hosted with Docker Compose.",
    section: "Setup",
    body: [
      { type: "p", text: "The fastest way to run OpsPilot is with Docker Compose. You'll need Docker, and an LLM model pulled into Ollama." },
      { type: "h2", text: "Start the stack" },
      { type: "code", lang: "bash", code: "docker compose up --build\n# pull a model for the assistant\ndocker compose exec ollama ollama pull phi3:mini" },
      { type: "h2", text: "Run database migrations" },
      { type: "p", text: "In production, apply schema changes with Alembic rather than auto-create:" },
      { type: "code", lang: "bash", code: "docker compose exec backend alembic upgrade head" },
      { type: "h2", text: "Bootstrap the first admin" },
      { type: "p", text: "Set `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` before first boot. The backend seeds (or promotes) that admin on startup. You'll also want to set `JWT_SECRET_KEY` and a `CREDENTIAL_ENCRYPTION_KEY` for encrypting cloud credentials at rest." },
      { type: "quote", text: "Keep ENABLE_K8S_WRITE_ACTIONS off in environments where the assistant should stay read-only." },
    ],
  },
  {
    slug: "connect-kubernetes",
    title: "Connect a Kubernetes cluster",
    description: "Point OpsPilot at a cluster to explore workloads and operate deployments.",
    section: "Setup",
    body: [
      { type: "p", text: "OpsPilot reads your kubeconfig to talk to a cluster. When running in Docker, mount your kube config read-only so the backend can reach the cluster you choose." },
      { type: "h2", text: "What you can do" },
      { type: "ul", items: [
        "Browse pods and deployments with live health status.",
        "Stream pod logs and open an in-browser pod shell.",
        "Scale and restart deployments — from the console or from chat.",
      ]},
      { type: "h2", text: "Guardrails" },
      { type: "p", text: "Write actions (scale, restart) are gated by a single switch, `ENABLE_K8S_WRITE_ACTIONS`. With it off, OpsPilot is a read-only window into your cluster. With it on, every write still passes through the confirm-before-execute flow and is audit-logged." },
    ],
  },
  {
    slug: "connect-aws",
    title: "Connect AWS",
    description: "Bring in Cost Explorer data and analyze IAM.",
    section: "Setup",
    body: [
      { type: "p", text: "Connect AWS to unlock cost intelligence and the IAM analyzer. You can use a named AWS profile (mounted read-only) or store explicit credentials." },
      { type: "h2", text: "Credentials are encrypted" },
      { type: "p", text: "If you store credentials, OpsPilot encrypts them at rest using Fernet. A `CREDENTIAL_ENCRYPTION_KEY` must be set — without it, saving credentials is blocked by design." },
      { type: "code", lang: "bash", code: "python -c \"from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())\"" },
      { type: "h2", text: "What you get" },
      { type: "ul", items: [
        "Cost Explorer reports broken down by service, account, and time range.",
        "An IAM analyzer that surfaces risky users, roles, and permissions.",
      ]},
    ],
  },
  {
    slug: "ai-assistant",
    title: "Using the AI assistant",
    description: "How chat, actions, and the confirm-before-execute flow work.",
    section: "Guides",
    body: [
      { type: "p", text: "The assistant streams answers token-by-token for ordinary questions. When it detects an actionable intent, it returns a proposed action instead of just text." },
      { type: "h2", text: "The action flow" },
      { type: "ol", items: [
        "You type an intent, e.g. `scale the api deployment to 5`.",
        "OpsPilot parses it into a concrete, proposed action and shows you exactly what it will do.",
        "You confirm. A short-lived signed token authorizes that one action.",
        "The backend validates the target exists, executes it, and writes an audit-log line attributed to you.",
      ]},
      { type: "h2", text: "Why confirm-before-execute" },
      { type: "p", text: "Language models are great at intent and bad at being trusted blindly. Splitting *propose* from *execute* keeps the speed of natural language while ensuring a human always approves anything that changes state." },
      { type: "h2", text: "It gets smarter" },
      { type: "p", text: "Questions and answers are indexed per-user for retrieval, so the assistant can ground future answers in your team's real history instead of generic guesses." },
    ],
  },
  {
    slug: "security",
    title: "Security & roles",
    description: "RBAC, encrypted secrets, audit logs, and the invite-only model.",
    section: "Guides",
    body: [
      { type: "h2", text: "Roles" },
      { type: "p", text: "OpsPilot has two roles: **admin** and **viewer**. Admins manage users and sensitive surfaces; viewers get read-focused access. There is no public registration — the first admin is bootstrapped, and admins invite everyone else." },
      { type: "h2", text: "Secrets at rest" },
      { type: "p", text: "Cloud credentials are encrypted with Fernet using `CREDENTIAL_ENCRYPTION_KEY`. If that key is absent, OpsPilot refuses to store credentials rather than holding them in plaintext." },
      { type: "h2", text: "Audit logs" },
      { type: "p", text: "Every write action — whether from the console or the assistant — is written to an audit log and attributed to the user who approved it." },
      { type: "h2", text: "Keep the model in-house" },
      { type: "p", text: "Because inference runs through Ollama, you can keep the LLM and all prompt context inside your own network. Nothing has to be sent to a third-party model provider." },
    ],
  },
];

export const docsSections = [
  "Overview",
  "Setup",
  "Guides",
];

export function getDoc(slug: string) {
  return docs.find((d) => d.slug === slug);
}
