/**
 * Shared submission handling for the request-access + contact forms.
 *
 * The marketing site has no database of its own. Submissions are validated
 * server-side and, if REQUEST_ACCESS_WEBHOOK_URL is set, forwarded to a webhook
 * (Slack / Zapier / Make.com / Formspree, etc.). Otherwise they're logged so a
 * first deploy works without external infra.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type SubmitResult = { ok: true } | { ok: false; status: number; error: string };

export async function handleSubmission(
  kind: "request-access" | "contact",
  raw: unknown,
): Promise<SubmitResult> {
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, status: 400, error: "Invalid request body." };
  }
  const data = raw as Record<string, unknown>;

  // Honeypot — bots fill hidden fields; humans don't.
  if (typeof data.company_website === "string" && data.company_website.trim() !== "") {
    return { ok: true }; // silently accept, drop
  }

  const name = String(data.name ?? "").trim();
  const email = String(data.email ?? "").trim();

  if (name.length < 2) return { ok: false, status: 400, error: "Please enter your name." };
  if (!EMAIL_RE.test(email)) {
    return { ok: false, status: 400, error: "Please enter a valid email address." };
  }
  if (kind === "contact" && String(data.message ?? "").trim().length < 5) {
    return { ok: false, status: 400, error: "Please enter a message." };
  }

  const payload = {
    kind,
    name,
    email,
    company: String(data.company ?? "").trim() || undefined,
    role: String(data.role ?? "").trim() || undefined,
    usecase: String(data.usecase ?? "").trim() || undefined,
    subject: String(data.subject ?? "").trim() || undefined,
    message: String(data.message ?? "").trim() || undefined,
    submittedAt: new Date().toISOString(),
  };

  const webhook = process.env.REQUEST_ACCESS_WEBHOOK_URL;
  if (webhook) {
    try {
      const res = await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        console.error(`[${kind}] webhook responded ${res.status}`);
        return { ok: false, status: 502, error: "Could not submit right now. Please try again." };
      }
    } catch (err) {
      console.error(`[${kind}] webhook error`, err);
      return { ok: false, status: 502, error: "Could not submit right now. Please try again." };
    }
  } else {
    // No sink configured — log so the deploy works out of the box.
    console.log(`[${kind}] submission`, payload);
  }

  return { ok: true };
}
