"use client";
import { useEffect, useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { useT } from "@/lib/i18n/useT";
import { cn } from "@/lib/utils";

/**
 * The wait for a photo, told as it really is: the upload is the one step we can watch (with its percentage); the
 * server then finds the page, traces the leads and reads, in that order, and answers once. Those three are shown as
 * one running group, never as a fake step-by-step progress bar.
 */
export function PhotoProgress({ name, upload, onCancel }: {
  name: string;
  /** 0-1 while uploading, null once the server has the file. */
  upload: number | null;
  onCancel: () => void;
}) {
  const t = useT();
  const [s, setS] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => setS(Math.round((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  const uploading = upload !== null;
  const server: [string, string][] = [["page", t("photo.steps.page")], ["trace", t("photo.steps.trace")], ["read", t("photo.steps.read")]];
  return (
    <section className="panel p-5" aria-labelledby="ph-steps" aria-busy="true">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="ph-steps" className="break-words font-display text-lg font-semibold text-ink">{t("photo.steps.title", { name })}</h2>
          <p className="mt-0.5 text-sm text-ink-2">{t("photo.steps.long")}</p>
        </div>
        <button type="button" className="btn-secondary" onClick={onCancel}><X size={15} aria-hidden /> {t("photo.steps.cancel")}</button>
      </div>
      <ol className="mt-4 space-y-2" aria-live="polite">
        <Step state={uploading ? "working" : "done"} label={uploading && upload! > 0 ? t("photo.steps.uploadPct", { pct: Math.round(upload! * 100) }) : t("photo.steps.upload")} />
        <li>
          <ol className={cn("space-y-2 rounded-[10px] border px-3 py-2", uploading ? "border-line" : "border-line-strong bg-surface-2")}>
            {server.map(([k, label]) => <Step key={k} state={uploading ? "waiting" : "working"} label={label} />)}
          </ol>
          <p className="mt-1.5 text-xs text-ink-3">{t("photo.steps.server")}</p>
        </li>
      </ol>
      <p className="mt-3 font-mono text-xs text-ink-3" aria-hidden>{t("photo.steps.elapsed", { s })}</p>
    </section>
  );
}

function Step({ state, label }: { state: "done" | "working" | "waiting"; label: string }) {
  const t = useT();
  return (
    <li className="flex items-center gap-2.5 text-sm">
      {state === "done" ? <Check size={16} className="shrink-0 text-ok" aria-hidden />
        : state === "working" ? <Loader2 size={16} className="shrink-0 animate-spin text-heart motion-reduce:animate-none" aria-hidden />
        : <span aria-hidden className="mx-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-line-strong" />}
      <span className={state === "waiting" ? "text-ink-3" : "text-ink"}>{label}</span>
      <span className="sr-only">({t(`photo.steps.${state}`)})</span>
    </li>
  );
}
