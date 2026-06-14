"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";

type Status = "idle" | "submitting" | "success" | "error";

export function RequestAccessForm() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string>("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("submitting");
    setError("");

    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());

    try {
      const res = await fetch("/api/request-access", {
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
          <h3 className="text-lg font-semibold text-dark-50">Request received</h3>
          <p className="mt-1.5 text-sm text-dark-400">
            Thanks for your interest in OpsPilot AI. We review requests in order and will email you
            an invite with onboarding steps.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setStatus("idle")}>
          Submit another request
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      {/* honeypot */}
      <input
        type="text"
        name="company_website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden
        className="hidden"
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Full name" name="name" placeholder="Ada Lovelace" required autoComplete="name" />
        <Field
          label="Work email"
          name="email"
          type="email"
          placeholder="ada@company.com"
          required
          autoComplete="email"
        />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Company" name="company" placeholder="Acme Inc." autoComplete="organization" />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="role" className="text-xs font-medium uppercase tracking-wide text-dark-400">
            Your role
          </label>
          <select id="role" name="role" className="input" defaultValue="">
            <option value="" disabled>
              Select a role
            </option>
            <option>Platform / DevOps Engineer</option>
            <option>Site Reliability Engineer</option>
            <option>Engineering Manager / Lead</option>
            <option>Founder / CTO</option>
            <option>Other</option>
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="usecase" className="text-xs font-medium uppercase tracking-wide text-dark-400">
          What would you use OpsPilot for? <span className="text-dark-600">(optional)</span>
        </label>
        <textarea
          id="usecase"
          name="usecase"
          rows={4}
          placeholder="e.g. manage a few EKS clusters and keep an eye on AWS spend…"
          className="input resize-none"
        />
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
            <Loader2 className="h-4 w-4 animate-spin" /> Submitting…
          </>
        ) : (
          "Request access"
        )}
      </Button>

      <p className="text-xs text-dark-500">
        OpsPilot is invite-only. We&apos;ll only use your details to review and process your request.
      </p>
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  placeholder,
  required,
  autoComplete,
}: {
  label: string;
  name: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
  autoComplete?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-xs font-medium uppercase tracking-wide text-dark-400">
        {label}
        {required ? <span className="ml-1 text-primary-400">*</span> : null}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        placeholder={placeholder}
        required={required}
        autoComplete={autoComplete}
        className="input"
      />
    </div>
  );
}
