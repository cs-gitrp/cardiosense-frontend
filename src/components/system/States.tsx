"use client";
import { useEffect, useState } from "react";
import { CloudOff, RotateCw } from "lucide-react";
import { ApiError, errorCopy } from "@/lib/cardiosense/client";
import { PaperTrace } from "@/components/reading/PaperTrace";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLang } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";

/** Title and advice for an error, in the reader's language. Words the server wrote are shown as written. */
function useErrorText(e: unknown): { title: string; detail: string; retry: boolean } {
  const t = useT();
  const lang = useLang();
  const base = errorCopy(e);
  if (!(e instanceof ApiError)) return { title: t("errors.generic"), detail: t("errors.genericDetail"), retry: base.retry };
  const said = (msg: string) => (lang === "en" ? msg : t("errors.serverSaid", { msg }));
  const own: Partial<Record<ApiError["kind"], [Key, string]>> = {
    offline: ["errors.offline", t("errors.offlineDetail")],
    unreachable: ["errors.unreachable", t("errors.unreachableDetail")],
    timeout: ["errors.timeout", t("errors.timeoutDetail")],
    rate_limited: ["errors.rateLimited", e.retryAfterSeconds ? t("errors.rateLimitedDetail", { s: e.retryAfterSeconds }) : t("errors.rateLimitedMinute")],
    too_large: ["errors.tooLarge", said(e.message)],
    invalid: ["errors.invalid", said(e.message)],
    not_found: ["errors.notFound", said(e.message)],
    unavailable: ["errors.unavailable", said(e.message)],
  };
  const [title, detail] = own[e.kind] ?? ["errors.server", said(e.message)];
  return { title: t(title), detail, retry: base.retry };
}

export function ErrorState({ error, onRetry, children, className }: {
  error: unknown; onRetry?: () => void; children?: React.ReactNode; className?: string;
}) {
  const t = useT();
  const c = useErrorText(error);
  const problems = (error as { problems?: string[] })?.problems ?? [];
  return (
    <div role="alert" className={cn("rounded border border-[color:var(--heart-line)] bg-heart-soft px-5 py-5", className)}>
      <div className="flex items-start gap-3">
        <CloudOff size={20} className="mt-0.5 shrink-0 text-heart" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-display font-semibold text-ink">{c.title}</p>
          <p className="mt-1 text-sm text-ink-2">{c.detail}</p>
          {problems.length > 1 && <ul className="mt-2 list-disc pl-5 text-sm text-ink-2">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
          <div className="mt-3 flex flex-wrap gap-2">
            {c.retry && onRetry && (
              <button type="button" onClick={onRetry} className="btn-secondary">
                <RotateCw size={15} aria-hidden /> {t("errors.tryAgain")}
              </button>
            )}
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

/** A wait with honest words: after a few seconds it explains that a sleeping server is waking up. ECG paper runs while
 * it works: the demo's own trace when one is being read, the sample recording's otherwise. With `page` the wait is the
 * whole page for now, so its line is the page's heading. */
export function Working({ label, page = false, wakeAfterSeconds = 8, strip = "ptbxl00057_norm" }: { label: string; page?: boolean; wakeAfterSeconds?: number; strip?: string }) {
  const t = useT();
  const [s, setS] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setS((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const Line = page ? "h1" : "p";
  return (
    <div className="cs-working">
      <div role="status" aria-live="polite">
        <Line className="display-m">{label}</Line>
        <p>{s < wakeAfterSeconds ? t("wait.usual") : t("wait.waking", { n: s })}</p>
      </div>
      <PaperTrace name={strip} base={0.6} />
    </div>
  );
}
