import type { Body } from "./prose";

export type Post = {
  slug: string;
  title: string;
  description: string;
  date: string; // ISO
  readingTime: string;
  tag: string;
  author: string;
  body: Body;
};

export const posts: Post[] = [
  {
    slug: "introducing-opspilot-ai",
    title: "Introducing OpsPilot AI",
    description:
      "An AI copilot for DevOps that turns natural language into real, audited operations across Kubernetes and AWS.",
    date: "2026-06-10",
    readingTime: "6 min read",
    tag: "Announcement",
    author: "Manil Grover",
    body: [
      { type: "p", text: "Running infrastructure is full of knowledge that lives in people's heads and muscle memory. The right `kubectl` incantation, where the AWS spend hides, which pod always crash-loops on Mondays. **OpsPilot AI** is our attempt to make that knowledge conversational — and safe to act on." },
      { type: "h2", text: "Why now" },
      { type: "p", text: "Two things changed at once. Language models got good enough to understand operational intent reliably, and infrastructure got complex enough that no single person holds the whole map. The gap between *I know what I want to do* and *I remember exactly how* keeps widening — and it's most painful at 3am, mid-incident, when the person who knew is asleep." },
      { type: "p", text: "Most ops tools answer that with more dashboards. We think the better answer is a conversation that can actually do the work." },
      { type: "h2", text: "Talk to your infrastructure" },
      { type: "p", text: "OpsPilot connects to your Kubernetes clusters and AWS account and lets you ask questions in plain English: *which pods are unhealthy?*, *why did the api deployment restart?*, *where is our spend going this month?* For read-only questions, it just answers — grounded in your live environment." },
      { type: "code", lang: "text", code: "you ›  which pods are unhealthy in production?\n\nOpsPilot ›  2 pods need attention in ns/production:\n  • api-7c9f4         CrashLoopBackOff  (12 restarts)\n  • worker-9b3a2      Pending           (unschedulable)\nWant me to pull logs for api-7c9f4?" },
      { type: "h2", text: "Act, with a human in the loop" },
      { type: "p", text: "The interesting part is acting. When you say *scale the api deployment to 5*, OpsPilot doesn't fire off a command and hope. It proposes the exact change, waits for your confirmation, then executes — and records an audit-log line attributed to you. We call it confirm-before-execute, and it's the core of how we think AI should touch production. There's a [whole post](/blog/confirm-before-execute) on why." },
      { type: "h2", text: "What's in the box" },
      { type: "table", head: ["Capability", "What it does"], rows: [
        ["AI Ops Assistant", "Chat that answers and proposes audited actions"],
        ["Kubernetes", "Explore workloads, stream logs, scale, restart, pod shell"],
        ["AWS cost", "Cost Explorer reports and an IAM analyzer"],
        ["Incidents", "Track incidents with a timeline and severity"],
        ["Logs", "Async AI analysis of noisy log payloads"],
        ["Monitoring", "Endpoint and uptime checks, grouped by project"],
        ["Security", "RBAC, encrypted secrets, full audit trail"],
      ]},
      { type: "h2", text: "Private by default" },
      { type: "p", text: "OpsPilot runs its language model through Ollama, so you can self-host the whole thing and keep prompts inside your network. Cloud credentials are encrypted at rest with Fernet, and access is invite-only — there's no public sign-up. If your data can't leave your perimeter, OpsPilot still works." },
      { type: "h2", text: "What's next" },
      { type: "ul", items: [
        "Deeper incident workflows that link alerts, logs, and actions.",
        "More cloud providers beyond AWS.",
        "Richer retrieval so the assistant learns your environment faster.",
      ]},
      { type: "p", text: "We're in beta and Starter is free. [Request access](/request-access) and tell us what you'd want to ask your clusters." },
    ],
  },
  {
    slug: "confirm-before-execute",
    title: "Why we built a confirm-before-execute AI ops assistant",
    description:
      "Language models are great at intent and bad at being trusted blindly. Here's the design that squares that circle.",
    date: "2026-06-06",
    readingTime: "7 min read",
    tag: "Engineering",
    author: "Manil Grover",
    body: [
      { type: "p", text: "There are two tempting extremes for AI in operations. One: a chatbot that can only talk, never touch anything — safe but not very useful. Two: an agent with your cluster credentials and free rein — useful right up until it isn't. We wanted neither." },
      { type: "table", head: ["Approach", "Can act?", "Safe to trust?"], rows: [
        ["Chat-only assistant", "No", "Yes — but you do all the work"],
        ["Autonomous agent", "Yes", "No — no human in the loop"],
        ["Confirm-before-execute", "Yes", "Yes — human approves every change"],
      ]},
      { type: "h2", text: "Split propose from execute" },
      { type: "p", text: "When the assistant detects an actionable intent, it doesn't run anything. It parses the request into a concrete, named action and shows you exactly what will happen. Only after you approve does a short-lived signed token authorize that single action, which the backend then validates and runs." },
      { type: "ol", items: [
        "Parse the intent into a concrete action.",
        "Show the user precisely what will change.",
        "On approval, mint a one-shot signed token for that action.",
        "Validate the target, execute, and write an audit-log line.",
      ]},
      { type: "h3", text: "Anatomy of an action token" },
      { type: "p", text: "The proposal isn't free text the backend re-parses — that would be fragile and replayable. It's a signed JWT that encodes the exact action, its target, and the user it was issued to, with a short expiry. To execute, the console hands that exact token back. The backend verifies the signature and ownership before doing anything." },
      { type: "code", lang: "json", code: "{\n  \"action\": \"scale_deployment\",\n  \"target\": \"deployment/api\",\n  \"namespace\": \"production\",\n  \"replicas\": 5,\n  \"sub\": \"user_42\",\n  \"exp\": 1750000000\n}" },
      { type: "p", text: "Because the action is baked into a signed token, a stale proposal can't be tampered with and an old one can't be replayed after it expires." },
      { type: "h2", text: "Guardrails on top" },
      { type: "p", text: "Confirm-before-execute is the core, but it doesn't stand alone. A few more guardrails make it production-safe:" },
      { type: "ul", items: [
        "**A master write switch** — `ENABLE_K8S_WRITE_ACTIONS=false` makes an entire environment read-only; proposals simply aren't offered.",
        "**Target validation** — the backend confirms the named deployment actually exists before acting.",
        "**Attribution** — every approved action is written to an audit log against the user who approved it.",
        "**RBAC** — viewers can't reach write surfaces in the first place.",
      ]},
      { type: "h2", text: "What it feels like" },
      { type: "p", text: "In practice the friction is almost nothing — one confirmation click — but the guarantee is everything: nothing changes state without a human saying yes." },
      { type: "quote", text: "The goal isn't an AI that acts on its own. It's an AI fast enough to keep up and careful enough to trust." },
      { type: "h2", text: "Principles we kept" },
      { type: "ul", items: [
        "Make the proposed change legible — show exactly what will happen, in plain terms.",
        "Never trust model output as authorization; trust a signed, owned, expiring token.",
        "Default to read-only; make writing an explicit, reversible decision.",
        "Leave a trail for everything.",
      ]},
      { type: "p", text: "The result is an assistant that feels fast and conversational, but never surprises you. That's the bar we think AI in production has to clear." },
    ],
  },
  {
    slug: "aws-cost-intelligence",
    title: "Where did the money go? AWS cost intelligence in OpsPilot",
    description:
      "Cost Explorer reports and an IAM analyzer, in the same place you run your clusters — and answerable in plain English.",
    date: "2026-06-04",
    readingTime: "5 min read",
    tag: "Product",
    author: "Manil Grover",
    body: [
      { type: "p", text: "The AWS bill is famously hard to read. Spend is spread across services, accounts, and regions, and the console makes you click through filters to assemble a picture that's stale by the time you've built it. OpsPilot brings that picture to where you already work — and lets you just *ask*." },
      { type: "h2", text: "Ask the bill a question" },
      { type: "p", text: "Instead of opening Cost Explorer and rebuilding the same filters, ask in plain English and get a grounded answer:" },
      { type: "code", lang: "text", code: "you ›  where is our spend going this month?\n\nOpsPilot ›  Top services, month-to-date:\n  • EC2      $1,204   ▲ 12% vs last month\n  • RDS      $642\n  • S3       $318\n  • Other    $501\nTotal: $2,665. EC2 is the biggest mover — want a daily breakdown?" },
      { type: "h2", text: "Cost Explorer, without the console" },
      { type: "p", text: "Under the hood OpsPilot pulls AWS Cost Explorer data into clean, shareable reports. You can slice spend the ways that actually matter:" },
      { type: "ul", items: [
        "By **service** — find the line item that moved.",
        "By **account** — see which team or environment is driving cost.",
        "By **time range** — compare this month to last, or zoom into a spike.",
        "As **synced snapshots** — keep history for trend comparison over time.",
      ]},
      { type: "h2", text: "Know your access, too" },
      { type: "p", text: "Cost and security are two sides of the same coin: both are about what's running and who can touch it. The IAM analyzer enumerates users, roles, and policies and surfaces the ones worth a second look — over-broad permissions, unused roles, the access nobody remembers granting." },
      { type: "h2", text: "Connect in read-only" },
      { type: "p", text: "You don't hand OpsPilot the keys to the kingdom. Use a named AWS profile mounted read-only, or store credentials encrypted at rest with Fernet. Either way, read-only access is all it needs:" },
      { type: "table", head: ["Feature", "Permissions"], rows: [
        ["Cost Explorer reports", "`ce:GetCostAndUsage` and related read actions"],
        ["IAM analyzer", "`iam:List*` and `iam:Get*`"],
      ]},
      { type: "p", text: "If you store explicit credentials, a `CREDENTIAL_ENCRYPTION_KEY` must be set — without it, OpsPilot refuses to save them rather than holding secrets in plaintext. See [Connect AWS](/docs/connect-aws) for the full setup." },
      { type: "h2", text: "Why it lives with your clusters" },
      { type: "p", text: "Cost questions and infrastructure questions are usually the same conversation — *that spike lines up with the deploy that doubled our replicas*. Keeping cost intelligence next to your Kubernetes views means one fewer tab, and an assistant that can reason across both." },
      { type: "p", text: "Cost intelligence is part of the Team plan. [Request access](/request-access) to try it." },
    ],
  },
  {
    slug: "local-llm-with-ollama",
    title: "Running a local LLM for private DevOps with Ollama",
    description:
      "How OpsPilot keeps prompts and infrastructure context inside your own network.",
    date: "2026-06-02",
    readingTime: "6 min read",
    tag: "Engineering",
    author: "Manil Grover",
    body: [
      { type: "p", text: "DevOps context is sensitive. Pod names, error logs, IAM policies, cost breakdowns — none of it is something most teams want to ship to a third-party model provider. So OpsPilot runs inference through **Ollama**, which you can host yourself." },
      { type: "h2", text: "What that buys you" },
      { type: "ul", items: [
        "Prompts and infrastructure context stay inside your network.",
        "No per-token bill from an external API for everyday questions.",
        "You choose the model — the default is small and fast, and you can swap it.",
        "No hard dependency on an external provider's uptime or rate limits.",
      ]},
      { type: "h2", text: "Choosing a model" },
      { type: "p", text: "The default is deliberately small so OpsPilot runs comfortably on modest hardware. As you give it more memory, you can trade up for stronger reasoning." },
      { type: "table", head: ["Model", "Good for", "Notes"], rows: [
        ["`phi3:mini`", "Default — fast, low memory", "Great for everyday questions and intents"],
        ["Mid-size (7–8B)", "Better reasoning", "Needs more RAM; slower first token"],
        ["Larger models", "Hardest questions", "Best on a GPU box"],
      ]},
      { type: "code", lang: "bash", code: "docker compose exec ollama ollama pull phi3:mini" },
      { type: "h2", text: "Retrieval keeps it grounded" },
      { type: "p", text: "A small model on its own won't know your environment. OpsPilot indexes your past questions and answers and retrieves the relevant ones at query time, so responses are grounded in your team's real history rather than generic guesses." },
      { type: "h3", text: "How retrieval works" },
      { type: "ol", items: [
        "Each user gets their own vector collection (`opspilot_user_{id}`) in ChromaDB.",
        "Questions and answers are embedded and indexed as you chat.",
        "On a new question, the most relevant prior exchanges are retrieved.",
        "Those snippets are injected as context, so a small model answers like it knows your world.",
      ]},
      { type: "h2", text: "Performance & sizing" },
      { type: "ul", items: [
        "Plan for roughly 8 GB of RAM for a comfortable default-model experience.",
        "Answers stream token-by-token, so the assistant feels responsive even before it's finished.",
        "First-token latency grows with model size — pick the smallest model that answers well enough.",
      ]},
      { type: "h2", text: "Swapping models" },
      { type: "p", text: "Point OpsPilot at any model you've pulled by setting `OLLAMA_MODEL`. Pull it once, set the variable, restart the backend." },
      { type: "code", lang: "bash", code: "docker compose exec ollama ollama pull llama3.1:8b\n# then set OLLAMA_MODEL=llama3.1:8b and restart the backend" },
      { type: "p", text: "Self-hosting the model is the difference between an assistant you can use on production and one that legal won't let you near. We chose the former." },
    ],
  },
];

export type Tag = "Announcement" | "Engineering" | "Product";

/** Per-tag accent used for badges and post covers. */
export const tagMeta: Record<string, { tone: "primary" | "cyan" | "purple" | "info" }> = {
  Announcement: { tone: "primary" },
  Engineering: { tone: "cyan" },
  Product: { tone: "purple" },
};

/** Distinct tags present across posts, in display order. */
export const allTags: string[] = Array.from(new Set(posts.map((p) => p.tag)));

export const sortedPosts = [...posts].sort((a, b) => (a.date < b.date ? 1 : -1));

export function getPost(slug: string) {
  return posts.find((p) => p.slug === slug);
}

export function formatDate(iso: string) {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
