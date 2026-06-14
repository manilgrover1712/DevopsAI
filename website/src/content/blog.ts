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
    readingTime: "4 min read",
    tag: "Announcement",
    author: "Manil Grover",
    body: [
      { type: "p", text: "Running infrastructure is full of knowledge that lives in people's heads and muscle memory. The right `kubectl` incantation, where the AWS spend hides, which pod always crash-loops on Mondays. **OpsPilot AI** is our attempt to make that knowledge conversational — and safe to act on." },
      { type: "h2", text: "Talk to your infrastructure" },
      { type: "p", text: "OpsPilot connects to your Kubernetes clusters and AWS account and lets you ask questions in plain English: *which pods are unhealthy?*, *why did the api deployment restart?*, *where is our spend going this month?* For read-only questions, it just answers." },
      { type: "h2", text: "Act, with a human in the loop" },
      { type: "p", text: "The interesting part is acting. When you say *scale the api deployment to 5*, OpsPilot doesn't fire off a command and hope. It proposes the exact change, waits for your confirmation, then executes — and records an audit-log line attributed to you. We call it confirm-before-execute, and it's the core of how we think AI should touch production." },
      { type: "h2", text: "Private by default" },
      { type: "p", text: "OpsPilot runs its language model through Ollama, so you can self-host the whole thing and keep prompts inside your network. Cloud credentials are encrypted at rest. Access is invite-only." },
      { type: "p", text: "We're in beta and Starter is free. [Request access](/request-access) and tell us what you'd want to ask your clusters." },
    ],
  },
  {
    slug: "confirm-before-execute",
    title: "Why we built a confirm-before-execute AI ops assistant",
    description:
      "Language models are great at intent and bad at being trusted blindly. Here's the design that squares that circle.",
    date: "2026-06-06",
    readingTime: "5 min read",
    tag: "Engineering",
    author: "Manil Grover",
    body: [
      { type: "p", text: "There are two tempting extremes for AI in operations. One: a chatbot that can only talk, never touch anything — safe but not very useful. Two: an agent with your cluster credentials and free rein — useful right up until it isn't. We wanted neither." },
      { type: "h2", text: "Split propose from execute" },
      { type: "p", text: "When the assistant detects an actionable intent, it doesn't run anything. It parses the request into a concrete, named action and shows you exactly what will happen. Only after you approve does a short-lived signed token authorize that single action, which the backend then validates and runs." },
      { type: "ol", items: [
        "Parse the intent into a concrete action.",
        "Show the user precisely what will change.",
        "On approval, mint a one-shot signed token for that action.",
        "Validate the target, execute, and write an audit-log line.",
      ]},
      { type: "h2", text: "Guardrails on top" },
      { type: "p", text: "Write actions are also gated by an environment switch, so an entire deployment can be locked to read-only. And because every approved action is attributed in the audit log, there's always an answer to *who did that, and why*." },
      { type: "p", text: "The result is an assistant that feels fast and conversational, but never surprises you. That's the bar we think AI in production has to clear." },
    ],
  },
  {
    slug: "local-llm-with-ollama",
    title: "Running a local LLM for private DevOps with Ollama",
    description:
      "How OpsPilot keeps prompts and infrastructure context inside your own network.",
    date: "2026-06-02",
    readingTime: "4 min read",
    tag: "Engineering",
    author: "Manil Grover",
    body: [
      { type: "p", text: "DevOps context is sensitive. Pod names, error logs, IAM policies, cost breakdowns — none of it is something most teams want to ship to a third-party model provider. So OpsPilot runs inference through **Ollama**, which you can host yourself." },
      { type: "h2", text: "What that buys you" },
      { type: "ul", items: [
        "Prompts and infrastructure context stay inside your network.",
        "No per-token bill from an external API for everyday questions.",
        "You choose the model — the default is small and fast, and you can swap it.",
      ]},
      { type: "h2", text: "Retrieval keeps it grounded" },
      { type: "p", text: "A small model on its own won't know your environment. OpsPilot indexes your past questions and answers and retrieves the relevant ones at query time, so responses are grounded in your team's real history rather than generic guesses." },
      { type: "code", lang: "bash", code: "docker compose exec ollama ollama pull phi3:mini" },
      { type: "p", text: "Self-hosting the model is the difference between an assistant you can use on production and one that legal won't let you near. We chose the former." },
    ],
  },
];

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
