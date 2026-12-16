"use client";
import { useEffect, useState } from "react";
import { CloudOff, Loader2, RotateCw } from "lucide-react";
import { errorCopy } from "@/lib/cardiosense/client";
import { cn } from "@/lib/utils";

export function ErrorState({ error, onRetry, children, className }: {
  error: unknown; onRetry?: () => void; children?: React.ReactNode; className?: string;
}) {
  const c = errorCopy(error);
  const problems = (error as { problems?: string[] })?.problems ?? [];
  return (
    <div role="alert" className={cn("rounded-2xl border border-rose-200 bg-rose-50/60 px-5 py-5", className)}>
      <div className="flex items-start gap-3">
        <CloudOff size={20} className="mt-0.5 shrink-0 text-rose-700" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-display font-semibold text-text">{c.title}</p>
          <p className="mt-1 text-sm text-text-muted">{c.detail}</p>
          {problems.length > 1 && (
            <ul className="mt-2 list-disc pl-5 text-sm text-text-muted">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {c.retry && onRetry && (
              <button type="button" onClick={onRetry} className="btn-secondary">
                <RotateCw size={15} aria-hidden /> Try again
              </button>
            )}
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

/** A wait with honest words: after a few seconds it explains that a sleeping server is waking up. */
export function Working({ label, wakeAfterSeconds = 8 }: { label: string; wakeAfterSeconds?: number }) {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setS((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div role="status" aria-live="polite" className="flex items-start gap-3 rounded-2xl border border-border bg-surface px-5 py-5">
      <Loader2 size={20} className="mt-0.5 shrink-0 animate-spin text-accent motion-reduce:animate-none" aria-hidden />
      <div>
        <p className="font-display font-semibold text-text">{label}</p>
        <p className="mt-1 text-sm text-text-muted">
          {s < wakeAfterSeconds
            ? "This usually takes a few seconds."
            : `${s} s so far. The server may have been asleep: it loads its models first, which can take a minute or two.`}
        </p>
      </div>
    </div>
  );
}
