import { Bot, Check, ShieldCheck, Terminal, User } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A static, annotated representation of OpsPilot's confirm-before-execute flow.
 * Pure presentation — no live data — used in the hero and the assistant showcase.
 */
export function AssistantMock({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "w-full overflow-hidden rounded-2xl border border-dark-700/60 bg-dark-900/80 shadow-2xl shadow-black/50 backdrop-blur-sm",
        className,
      )}
    >
      {/* window chrome */}
      <div className="flex items-center gap-2 border-b border-dark-700/60 bg-dark-800/60 px-4 py-3">
        <span className="h-3 w-3 rounded-full bg-danger/70" />
        <span className="h-3 w-3 rounded-full bg-warning/70" />
        <span className="h-3 w-3 rounded-full bg-success/70" />
        <span className="ml-2 inline-flex items-center gap-1.5 text-xs font-medium text-dark-400">
          <Terminal className="h-3.5 w-3.5" />
          OpsPilot · Assistant
        </span>
      </div>

      <div className="flex flex-col gap-4 p-5">
        {/* user */}
        <div className="flex items-start justify-end gap-2.5">
          <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-primary-600/90 px-4 py-2.5 text-sm text-white shadow-lg shadow-primary-600/20">
            scale the <span className="font-semibold">api</span> deployment to 5
            <span className="animate-blink ml-0.5 font-light text-white/50">|</span>
          </div>
          <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-dark-700 text-dark-200">
            <User className="h-4 w-4" />
          </span>
        </div>

        {/* assistant proposes */}
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-primary-500 to-primary-700 text-white">
            <Bot className="h-4 w-4" />
          </span>
          <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-dark-700/60 bg-dark-800/80 px-4 py-3 text-sm text-dark-200">
            <p className="mb-2.5 text-dark-300">Here&apos;s what I&apos;ll do — confirm to run it:</p>
            <div className="rounded-xl border border-dark-700/60 bg-dark-950/70 p-3 font-mono text-[12.5px] leading-relaxed">
              <div className="text-dark-400">
                <span className="text-primary-300">action</span>: scale_deployment
              </div>
              <div className="text-dark-400">
                <span className="text-primary-300">target</span>: deployment/api · ns/production
              </div>
              <div className="text-dark-400">
                <span className="text-primary-300">replicas</span>:{" "}
                <span className="text-warning">3</span> →{" "}
                <span className="text-success">5</span>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-success px-3 py-1.5 text-xs font-semibold text-dark-950">
                <Check className="h-3.5 w-3.5" /> Confirm
              </span>
              <span className="rounded-lg border border-dark-700/60 px-3 py-1.5 text-xs font-medium text-dark-400">
                Cancel
              </span>
            </div>
          </div>
        </div>

        {/* executed + audit */}
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-primary-500 to-primary-700 text-white">
            <Bot className="h-4 w-4" />
          </span>
          <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-success/20 bg-success/5 px-4 py-3 text-sm">
            <p className="flex items-center gap-1.5 font-medium text-success">
              <Check className="h-4 w-4" /> Scaled deployment/api to 5 replicas
            </p>
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-dark-500">
              <ShieldCheck className="h-3.5 w-3.5" />
              Audit log · you · just now
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
