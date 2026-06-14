export type Plan = {
  id: string;
  name: string;
  price: string;
  period?: string;
  description: string;
  features: string[];
  cta: { label: string; href: string };
  highlighted?: boolean;
  badge?: string;
};

export const plans: Plan[] = [
  {
    id: "starter",
    name: "Starter",
    price: "$0",
    period: "while in beta",
    description: "For individuals and small teams kicking the tires on AI-assisted ops.",
    features: [
      "AI Ops Assistant (chat)",
      "Kubernetes explorer & logs",
      "Up to 1 connected cluster",
      "Confirm-before-execute actions",
      "Community support",
    ],
    cta: { label: "Request access", href: "/request-access" },
  },
  {
    id: "team",
    name: "Team",
    price: "$49",
    period: "per user / month",
    description: "For platform & SRE teams running real infrastructure together.",
    features: [
      "Everything in Starter",
      "AWS cost intelligence & IAM analyzer",
      "Incident tracking & log analysis",
      "Endpoint monitoring projects",
      "RBAC (admin / viewer) & audit logs",
      "Priority email support",
    ],
    cta: { label: "Request access", href: "/request-access" },
    highlighted: true,
    badge: "Most popular",
  },
  {
    id: "enterprise",
    name: "Enterprise",
    price: "Custom",
    description: "For organizations with self-hosting, compliance, and scale requirements.",
    features: [
      "Everything in Team",
      "Self-hosted / air-gapped deployment",
      "Local LLM via Ollama — prompts stay in your network",
      "SSO & advanced role mapping",
      "Audit log export & retention controls",
      "Dedicated support & onboarding",
    ],
    cta: { label: "Talk to us", href: "/contact" },
  },
];

export type MatrixRow = {
  label: string;
  values: [string | boolean, string | boolean, string | boolean];
};

export const featureMatrix: { groups: { title: string; rows: MatrixRow[] }[] } = {
  groups: [
    {
      title: "AI & automation",
      rows: [
        { label: "AI Ops Assistant", values: [true, true, true] },
        { label: "Confirm-before-execute actions", values: [true, true, true] },
        { label: "RAG over your ops history", values: [true, true, true] },
        { label: "Local LLM (Ollama)", values: [false, "Optional", true] },
      ],
    },
    {
      title: "Infrastructure",
      rows: [
        { label: "Connected clusters", values: ["1", "5", "Unlimited"] },
        { label: "Kubernetes scale / restart", values: [true, true, true] },
        { label: "Pod shell & log streaming", values: [true, true, true] },
        { label: "AWS cost & IAM analysis", values: [false, true, true] },
        { label: "Incidents & log analysis", values: [false, true, true] },
        { label: "Endpoint monitoring", values: [false, true, true] },
      ],
    },
    {
      title: "Security & support",
      rows: [
        { label: "RBAC (admin / viewer)", values: [true, true, true] },
        { label: "Encrypted credentials at rest", values: [true, true, true] },
        { label: "Audit logs", values: ["Basic", true, "Export"] },
        { label: "SSO", values: [false, false, true] },
        { label: "Support", values: ["Community", "Priority email", "Dedicated"] },
      ],
    },
  ],
};
