"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";

type Status = "idle" | "submitting" | "success" | "error";

export function ContactForm() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("submitting");
    setError("");
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "Something went wrong. Please try again.");
      }
      setStatus("success");
      form.reset();
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  }

  if (status === "success") {
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-success/25 bg-success/5 p-8 text-center">
        <CheckCircle2 className="h-10 w-10 text-success" />
        <div>
          <h3 className="text-lg font-semibold text-dark-50">Message sent</h3>
          <p className="mt-1.5 text-sm text-dark-400">
            Thanks for reaching out — we&apos;ll get back to you shortly.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setStatus("idle")}>
          Send another message
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <input type="text" name="company_website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="c-name" className="text-xs font-medium uppercase tracking-wide text-dark-400">
            Name <span className="text-primary-400">*</span>
          </label>
          <input id="c-name" name="name" required autoComplete="name" className="input" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="c-email" className="text-xs font-medium uppercase tracking-wide text-dark-400">
            Email <span className="text-primary-400">*</span>
          </label>
          <input id="c-email" name="email" type="email" required autoComplete="email" className="input" />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="c-subject" className="text-xs font-medium uppercase tracking-wide text-dark-400">
          Subject
        </label>
        <input id="c-subject" name="subject" className="input" placeholder="How can we help?" />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="c-message" className="text-xs font-medium uppercase tracking-wide text-dark-400">
          Message <span className="text-primary-400">*</span>
        </label>
        <textarea id="c-message" name="message" rows={5} required className="input resize-none" />
      </div>

      {status === "error" ? (
        <p className="flex items-center gap-2 text-sm text-danger">
          <AlertCircle className="h-4 w-4" />
          {error}
        </p>
      ) : null}

      <Button type="submit" size="lg" disabled={status === "submitting"} className="w-full sm:w-auto">
        {status === "submitting" ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> Sending…
          </>
        ) : (
          "Send message"
        )}
      </Button>
    </form>
  );
}
