export const siteConfig = {
  name: "OpsPilot AI",
  shortName: "OpsPilot",
  tagline: "DevOps Intelligence Platform",
  description:
    "OpsPilot AI is an AI copilot for DevOps. Chat with your Kubernetes clusters and AWS account, diagnose incidents, and take real, audited actions — all from natural language.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://opspilot.ai",
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "https://app.opspilot.ai/login",
  author: "Manil Grover",
  social: {
    github: "https://github.com/manilgrover",
    twitter: "https://twitter.com/opspilotai",
    linkedin: "https://www.linkedin.com/company/opspilot-ai",
  },
  contactEmail: "hello@opspilot.ai",
};

export type SiteConfig = typeof siteConfig;
