import { Rocket, Users, Building2, type LucideIcon } from "lucide-react";

export type Plan = {
  id: string;
  name: string;
  icon: LucideIcon;
  tagline: string;
  price: string;
  period?: string;
  /** Optional annual pricing — when present, the billing toggle shows it. */
  priceAnnual?: string;
  periodAnnual?: string;
  annualSave?: string;
  description: string;
  featuresLabel: string;
  features: string[];
  cta: { label: string; href: string };
  highlighted?: boolean;
  badge?: string;
};

export const plans: Plan[] = [
  {
    id: "starter",
    name: "Starter",
    icon: Rocket,
    tagline: "Kick the tires",
    price: "$0",
    period: "while in beta",
    description: "For individuals and small teams trying AI-assisted ops.",
    featuresLabel: "What's included",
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
    icon: Users,
    tagline: "For growing teams",
    price: "$49",
    period: "per user / month",
    priceAnnual: "$39",
    periodAnnual: "per user / month",
    annualSave: "Save 20% billed annually",
    description: "For platform & SRE teams running real infrastructure together.",
    featuresLabel: "Everything in Starter, plus",
    features: [
      "AWS cost intelligence & IAM analyzer",
      "Incident tracking & log analysis",
      "Endpoint monitoring projects",
      "Up to 5 connected clusters",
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
    icon: Building2,
    tagline: "For scale & compliance",
    price: "Custom",
    description: "For organizations with self-hosting, compliance, and scale requirements.",
    featuresLabel: "Everything in Team, plus",
    features: [
      "Self-hosted / air-gapped deployment",
      "Local LLM via Ollama — prompts stay in your network",
      "SSO & advanced role mapping",
      "Audit log export & retention controls",
      "Unlimited clusters",
      "Dedicated support & onboarding",
    ],
    cta: { label: "Talk to us", href: "/contact" },
  },
];

export type BillingPeriod = "monthly" | "annual";

/** Short reassurance items shown under the pricing header. */
export const pricingValueProps: string[] = [
  "Free during beta",
  "No credit card required",
  "Self-hostable",
  "Cancel anytime",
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
