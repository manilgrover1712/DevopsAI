export type QA = { q: string; a: string };

export const faqs: QA[] = [
  {
    q: "Can the AI actually change my infrastructure?",
    a: "Yes — but never silently. When you ask for an action like scaling or restarting a deployment, OpsPilot proposes the exact change and waits for you to confirm. Only after you approve does it execute, and it writes an audit-log line for every action. Write actions can also be disabled entirely per environment.",
  },
  {
    q: "Does my data or prompts leave my network?",
    a: "They don't have to. OpsPilot runs its language model through Ollama, which can be self-hosted, so prompts and infrastructure context stay inside your own network. Cloud credentials are encrypted at rest with Fernet, and you can connect AWS with a read-only profile.",
  },
  {
    q: "Which platforms does it work with?",
    a: "Kubernetes for workloads (pods, deployments, logs, scale, restart, shell) and AWS for cost intelligence and IAM analysis. The assistant ties them together so you can ask questions and take action across both from one place.",
  },
  {
    q: "How is access controlled?",
    a: "OpsPilot is invite-only — there's no public sign-up. Inside a workspace there are two roles: admin and viewer. Admins manage users and sensitive surfaces; viewers get read-focused access. Every write action is attributed to a user in the audit log.",
  },
  {
    q: "Can I self-host it?",
    a: "Yes. OpsPilot is built to run on your own infrastructure with Docker Compose or Kubernetes. Enterprise plans add air-gapped deployment, SSO, and audit export. See the docs to get started.",
  },
  {
    q: "How do I get access during the beta?",
    a: "Request access from this site. We review requests and send an invite with onboarding steps. Starter is free while we're in beta.",
  },
];
