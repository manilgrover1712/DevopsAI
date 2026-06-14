import {
  Bot,
  Boxes,
  DollarSign,
  AlertTriangle,
  ScrollText,
  Activity,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

export type Tone = "primary" | "success" | "warning" | "danger" | "info" | "purple" | "cyan";

export type Feature = {
  id: string;
  icon: LucideIcon;
  tone: Tone;
  name: string;
  tagline: string;
  summary: string;
  points: string[];
};

/** Used on the home FeatureGrid (first 6) and the /features deep-dive page. */
export const features: Feature[] = [
  {
    id: "assistant",
    icon: Bot,
    tone: "primary",
    name: "AI Ops Assistant",
    tagline: "Ask in plain English. Act with confidence.",
    summary:
      "A chat assistant that understands your infrastructure and turns natural language into real operations — with a confirm-before-execute step on every action.",
    points: [
      "Natural-language intents like “scale the api deployment to 5” or “restart the web pods”.",
      "Every action is proposed, confirmed, then executed — never a surprise.",
      "RAG-powered: it learns from your past ops Q&A so answers get sharper over time.",
      "Full audit trail for every command the assistant runs.",
    ],
  },
  {
    id: "kubernetes",
    icon: Boxes,
    tone: "info",
    name: "Kubernetes Management",
    tagline: "Your whole cluster, one conversation.",
    summary:
      "Explore workloads, stream logs, and operate deployments without context-switching between kubectl tabs.",
    points: [
      "Browse pods, deployments, and namespaces with live health status.",
      "Scale and restart deployments from chat or the console.",
      "Stream pod logs and open an interactive pod shell in the browser.",
      "Write actions are gated and can be disabled per environment.",
    ],
  },
  {
    id: "cost",
    icon: DollarSign,
    tone: "success",
    name: "AWS Cost Intelligence",
    tagline: "Stop guessing where the spend goes.",
    summary:
      "Cost Explorer reports and an IAM analyzer that make your cloud bill and access posture legible.",
    points: [
      "Pull AWS Cost Explorer data into clean, shareable reports.",
      "Break spend down by service, account, and time range.",
      "Analyze IAM users, roles, and permissions for risk.",
      "Credentials encrypted at rest — or use a read-only AWS profile.",
    ],
  },
  {
    id: "incidents",
    icon: AlertTriangle,
    tone: "warning",
    name: "Incident Tracking",
    tagline: "From alert to root cause, faster.",
    summary:
      "Capture incidents, keep a timeline, and let the assistant help you reason about what broke.",
    points: [
      "Track incidents with severity, status, and a running timeline.",
      "Tie incidents to the logs and clusters they came from.",
      "Ask the assistant to summarize and suggest next steps.",
    ],
  },
  {
    id: "logs",
    icon: ScrollText,
    tone: "purple",
    name: "Log Analysis",
    tagline: "Signal out of the noise.",
    summary:
      "Hand off noisy logs to async AI analysis and get back a readable summary of what matters.",
    points: [
      "Background analysis runs on a task queue — no blocked UI.",
      "Surface errors, patterns, and likely culprits.",
      "Results feed the assistant’s knowledge for future questions.",
    ],
  },
  {
    id: "monitoring",
    icon: Activity,
    tone: "cyan",
    name: "Endpoint Monitoring",
    tagline: "Know before your users do.",
    summary:
      "Group endpoint checks into projects and watch uptime and latency from one dashboard.",
    points: [
      "Organize monitors into projects per service or team.",
      "Track uptime, response time, and status at a glance.",
      "A clear health dashboard built on the same design system.",
    ],
  },
  {
    id: "security",
    icon: ShieldCheck,
    tone: "danger",
    name: "Security & Governance",
    tagline: "Built for teams that can’t cut corners.",
    summary:
      "Role-based access, encrypted secrets, audit logs, and invite-only access — security is the default, not an add-on.",
    points: [
      "RBAC with admin and viewer roles; admin-only management surfaces.",
      "Credentials encrypted at rest with Fernet; key required to save secrets.",
      "Audit log line written for every write action the assistant takes.",
      "Invite-only — no public sign-up.",
      "Run the LLM locally with Ollama so prompts never leave your network.",
    ],
  },
];

export const homeFeatures = features.filter((f) => f.id !== "security");
