"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Check, ClipboardList, Copy, Pencil, Plus, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import { ApiError } from "@/lib/cardiosense/client";
import { guideAppointment, type GuideSource } from "@/lib/guide/client";
import { cleanQuestions, loadQuestions, MAX_QUESTION_CHARS, MAX_QUESTIONS, saveQuestions, forgetQuestions, suggested } from "@/lib/guide/questions";
import { useT } from "@/lib/i18n/useT";
import { useLang, useLens } from "@/lib/prefs/useLens";

type State = { k: "loading" } | { k: "ready" } | { k: "error"; kind: string; retryAfter: number | null };

/** Before your appointment: 3 to 5 questions for the doctor, built from the reading, editable. Edits are kept on this
 * device only when the reading is saved in My heart (`savedId`), and then go on the doctor's page. */
export function AppointmentCard({ source, savedId }: { source: GuideSource; savedId?: string }) {
  const t = useT();
  const lens = useLens();
  const lang = useLang();
  const [state, setState] = useState<State>({ k: "loading" });
  const [items, setItems] = useState<string[]>([]);
  const [edited, setEdited] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const headId = useId();
  const editRef = useRef<HTMLDivElement>(null);
  const key = source.kind === "demo" ? source.id : source.analysis;

  const fetchSuggested = useCallback((signal?: AbortSignal) => {
    setState({ k: "loading" });
    guideAppointment(source, lens, lang, { signal })
      .then((r) => {
        if (signal?.aborted) return;
        setItems(suggested(r, source.analysis));
        setState({ k: "ready" });
      })
      .catch((e) => {
        if (signal?.aborted) return;
        setState({ k: "error", kind: e instanceof ApiError ? e.kind : "unknown", retryAfter: e instanceof ApiError ? e.retryAfterSeconds : null });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, lens, lang]);

  useEffect(() => {
    const kept = savedId ? loadQuestions(savedId) : null;
    if (kept) {
      setItems(kept.questions);
      setEdited(true);
      setState({ k: "ready" });
      return;
    }
    if (edited) return; // the person's own words are not replaced when the language or lens changes
    const c = new AbortController();
    fetchSuggested(c.signal);
    return () => c.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchSuggested, savedId]);

  const startEdit = () => {
    setDraft(items.length ? items : [""]);
    setEditing(true);
    window.setTimeout(() => editRef.current?.querySelector("textarea")?.focus(), 0);
  };
  const finish = () => {
    const next = cleanQuestions(draft);
    setItems(next);
    setEdited(true);
    setEditing(false);
    if (savedId) saveQuestions(savedId, next);
  };
  const reset = () => {
    if (savedId) forgetQuestions(savedId);
    setEdited(false);
    setEditing(false);
    fetchSuggested();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(items.map((q, i) => `${i + 1}. ${q}`).join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the text is on screen to select */
    }
  };

  const errorText = state.k !== "error" ? "" : state.kind === "offline" ? t("guide.errors.offline")
    : state.kind === "rate_limited" ? (state.retryAfter ? t("guide.errors.rate", { s: state.retryAfter }) : t("guide.errors.rateSoon"))
    : state.kind === "unreachable" ? t("guide.errors.unreachable") : t("guide.errors.server");

  return (
    <section className="panel p-5" aria-labelledby={headId} data-testid="appointment-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-xl">
          <h2 id={headId} className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
            <ClipboardList size={19} className="text-heart" aria-hidden /> {t("guide.appt.title")}
          </h2>
          <p className="mt-0.5 text-sm text-ink-2">{t("guide.appt.intro")}</p>
        </div>
        {state.k === "ready" && !editing && (
          <div className="flex flex-wrap gap-2">
            {items.length > 0 && (
              <button type="button" className="btn-secondary !py-2" onClick={copy}>
                {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {copied ? t("guide.appt.copied") : t("guide.appt.copy")}
              </button>
            )}
            <button type="button" className="btn-secondary !py-2" onClick={startEdit}><Pencil size={15} aria-hidden /> {t("guide.appt.edit")}</button>
          </div>
        )}
      </div>

      <div className="mt-3" aria-live="polite">
        {state.k === "loading" && <p className="text-sm text-ink-3" role="status">{t("guide.appt.loading")}</p>}
        {state.k === "error" && (
          <div role="alert" className="rounded-[12px] border border-[color:var(--heart-line)] bg-heart-soft px-3.5 py-3 text-sm text-ink">
            <p>{errorText}</p>
            <button type="button" className="btn-secondary mt-2 !py-1.5" onClick={() => fetchSuggested()}><RotateCw size={14} aria-hidden /> {t("guide.errors.retry")}</button>
          </div>
        )}
        {state.k === "ready" && !editing && (
          items.length ? (
            <ol className="list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-ink marker:font-mono marker:text-ink-3">
              {items.map((q, i) => <li key={i} className="pl-1">{q}</li>)}
            </ol>
          ) : <p className="text-sm text-ink-2">{t("guide.appt.empty")}</p>
        )}
        {editing && (
          <div ref={editRef} className="space-y-2.5">
            {draft.map((q, i) => (
              <div key={i} className="flex items-start gap-2">
                <label className="sr-only" htmlFor={`${headId}-q${i}`}>{t("guide.appt.question", { n: i + 1 })}</label>
                <span className="mt-2.5 w-5 shrink-0 text-right font-mono text-sm text-ink-3" aria-hidden>{i + 1}.</span>
                <textarea id={`${headId}-q${i}`} rows={2} value={q} maxLength={MAX_QUESTION_CHARS} placeholder={t("guide.appt.addPlaceholder")}
                  onChange={(e) => setDraft((d) => d.map((x, j) => (j === i ? e.target.value : x)))}
                  className="field min-h-[44px] flex-1 resize-y !py-2 text-[15px]" />
                <button type="button" className="btn-ghost mt-1 !p-2" aria-label={t("guide.appt.remove", { n: i + 1 })}
                  onClick={() => setDraft((d) => d.filter((_, j) => j !== i))}><Trash2 size={16} aria-hidden /></button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2 pt-1">
              {draft.length < MAX_QUESTIONS && (
                <button type="button" className="btn-secondary !py-2" onClick={() => setDraft((d) => [...d, ""])}><Plus size={15} aria-hidden /> {t("guide.appt.add")}</button>
              )}
              <button type="button" className="btn-primary !py-2" onClick={finish}><Check size={15} aria-hidden /> {t("guide.appt.done")}</button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-ink-3">
        <p>{savedId ? t("guide.appt.kept") : t("guide.appt.notKept")}</p>
        {edited && !editing && (
          <button type="button" className="inline-flex items-center gap-1 font-medium hover:text-heart" onClick={reset}>
            <RotateCcw size={12} aria-hidden /> {t("guide.appt.reset")}
          </button>
        )}
      </div>
    </section>
  );
}
