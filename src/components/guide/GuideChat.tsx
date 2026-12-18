"use client";
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUp, ExternalLink, Info, MapPin, Phone, RotateCcw, RotateCw, ShieldCheck, X } from "lucide-react";
import { citationTarget, citationText, segments } from "@/lib/guide/citations";
import type { Citation, GuideAnswer, Tapped } from "@/lib/guide/types";
import type { ChatError, GuideChatState, Turn } from "@/lib/guide/useGuideChat";
import { MAX_CHARS } from "@/lib/guide/client";
import { useT } from "@/lib/i18n/useT";
import { cn } from "@/lib/utils";

type T = ReturnType<typeof useT>;

export function tappedText(t: T, p: Tapped): string {
  const secs = p.t_ms == null ? "–" : (p.t_ms / 1000).toFixed(2);
  return p.wave
    ? t("guide.tapped.wave", { wave: t(`guide.waves.${p.wave}`), lead: p.lead, t: secs })
    : t("guide.tapped.point", { lead: p.lead, t: secs });
}

/** A citation: a reading field shows its place on the reading, a finding its atlas page, a source its page. */
function Cite({ c, onField, children, className }: { c: Citation; onField?: (field: string) => void; children: React.ReactNode; className?: string }) {
  const t = useT();
  const target = citationTarget(c);
  const label = t("guide.source", { n: c.ref, text: citationText(c) });
  const cls = cn("rounded-[4px] font-medium text-heart underline decoration-[color:var(--heart-line)] underline-offset-2 hover:decoration-heart focus-visible:outline focus-visible:outline-2 focus-visible:outline-heart", className);
  if (target.type === "field" && onField) {
    return <button type="button" className={cls} aria-label={`${label} (${t("guide.onPage")})`} onClick={() => onField(target.field)}>{children}</button>;
  }
  if (target.type === "page") return <Link href={target.href} className={cls} aria-label={label}>{children}</Link>;
  if (target.type === "external") {
    return (
      <a href={target.href} target="_blank" rel="noopener noreferrer" className={cls} aria-label={`${label} (${t("guide.newTab")})`}>
        {children}
      </a>
    );
  }
  return <span className={cn("text-ink-2", className)} title={label}>{children}</span>;
}

/** The answer's text with its [n] markers as small links. */
function AnswerText({ text, citations, onField }: { text: string; citations: Citation[]; onField?: (f: string) => void }) {
  const byRef = new Map(citations.map((c) => [c.ref, c]));
  return (
    <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink">
      {segments(text).map((s, i) =>
        "text" in s ? <span key={i}>{s.text}</span> : (
          <sup key={i} className="ml-0.5 whitespace-nowrap text-[11px]">
            {s.refs.map((r) => {
              const c = byRef.get(r);
              return c ? <Cite key={r} c={c} onField={onField} className="px-0.5">[{r}]</Cite> : <span key={r}>[{r}]</span>;
            })}
          </sup>
        ),
      )}
    </p>
  );
}

function Sources({ citations, onField }: { citations: Citation[]; onField?: (f: string) => void }) {
  const t = useT();
  if (!citations.length) return null;
  return (
    <div className="mt-2.5 border-t border-line pt-2">
      <p className="label-mono mb-1">{t("guide.sources")}</p>
      <ol className="space-y-1 text-[12.5px] leading-snug">
        {citations.map((c) => {
          const target = citationTarget(c);
          return (
            <li key={c.ref} className="flex gap-1.5">
              <span className="font-mono text-ink-3">{c.ref}.</span>
              <Cite c={c} onField={onField} className="min-w-0 break-words text-left no-underline hover:underline">
                {citationText(c)}
                {target.type === "external" && <ExternalLink size={11} className="ml-1 inline align-[-1px]" aria-hidden />}
                {target.type === "field" && onField && <MapPin size={11} className="ml-1 inline align-[-1px]" aria-hidden />}
              </Cite>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function EmergencyCard({ text }: { text: string }) {
  const t = useT();
  return (
    <div role="alert" className="rounded-[14px] border-2 border-heart bg-heart-soft p-4" data-testid="guide-emergency">
      <p className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
        <Phone size={18} className="text-heart" aria-hidden /> {t("guide.emergency.title")}
      </p>
      <a href="tel:112" className="btn-primary mt-3 w-full !py-3 text-base">
        <Phone size={17} aria-hidden /> {t("guide.emergency.call", { number: "112" })}
      </a>
      <p className="mt-1 text-center text-xs text-ink-2">{t("guide.emergency.callHint")}</p>
      <p className="mt-3 text-[15px] leading-relaxed text-ink">{text}</p>
    </div>
  );
}

function AssistantTurn({ turn, onField }: { turn: Extract<Turn, { role: "assistant" }>; onField?: (f: string) => void }) {
  const t = useT();
  const a: GuideAnswer = turn.answer;
  const flags = a.flags ?? ({} as GuideAnswer["flags"]);
  if (a.kind === "emergency" || flags.red_flag) return <EmergencyCard text={turn.text} />;
  const label = flags.refused ? t("guide.refusal") : a.kind === "off_topic" || flags.off_topic ? t("guide.offTopic") : null;
  return (
    <div className={cn("rounded-[14px] border px-4 py-3", label ? "border-line-strong bg-surface-2" : "border-line bg-surface")} data-kind={a.kind}>
      {label && (
        <p className="mb-1 flex items-center gap-1.5 text-[12.5px] font-medium text-ink-2">
          <ShieldCheck size={14} aria-hidden /> {label}
        </p>
      )}
      <AnswerText text={turn.text} citations={turn.replaced ? [] : a.citations ?? []} onField={onField} />
      {!turn.replaced && <Sources citations={a.citations ?? []} onField={onField} />}
      {flags.fallback_used && !flags.not_configured && !turn.replaced && (
        <p className="mt-2 text-[11.5px] text-ink-3">{t("guide.fromFacts")}</p>
      )}
    </div>
  );
}

function errorText(t: T, e: ChatError): string {
  switch (e.kind) {
    case "offline": return t("guide.errors.offline");
    case "rate_limited": return e.retryAfter ? t("guide.errors.rate", { s: e.retryAfter }) : t("guide.errors.rateSoon");
    case "unreachable": return t("guide.errors.unreachable");
    case "timeout": return t("guide.errors.timeout");
    default: return t("guide.errors.server");
  }
}

export interface GuideChatProps {
  chat: GuideChatState;
  /** The point tapped on the trace, sent with the next message. */
  tapped?: Tapped | null;
  onClearTapped?: () => void;
  /** Shows a reading field on the page; without it, field citations are plain text. */
  onField?: (field: string) => void;
  autoFocus?: boolean;
  className?: string;
}

/** The conversation: greeting, answers with their proof, follow-up chips, and the message box. */
export function GuideChat({ chat, tapped, onClearTapped, onField, autoFocus, className }: GuideChatProps) {
  const t = useT();
  const [text, setText] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const inputId = useId();
  const hintId = useId();
  const { turns, busy, error, chips, configured, full } = chat;

  useEffect(() => {
    if (autoFocus) box.current?.focus({ preventScroll: true });
  }, [autoFocus]);
  // keep the newest message in view, inside the conversation only (never scroll the page under it)
  useEffect(() => {
    const el = log.current;
    if (!el) return;
    // a new answer is read from its start; anything else (a question sent, the wait) shows the end
    const turnsEls = el.querySelectorAll<HTMLElement>("[data-turn]");
    const last = turnsEls[turnsEls.length - 1];
    el.scrollTop = !busy && last?.dataset.turn === "assistant" ? Math.max(0, last.offsetTop - 12) : el.scrollHeight;
  }, [turns.length, busy, error]);

  const submit = (value: string) => {
    const v = value.trim() || (tapped ? t("guide.tapped.question") : "");
    if (!v || busy || full) return;
    chat.send(v, tapped ?? null);
    setText("");
    onClearTapped?.();
    box.current?.focus({ preventScroll: true });
  };
  const lastAssistant = [...turns].reverse().find((x) => x.role === "assistant") as Extract<Turn, { role: "assistant" }> | undefined;
  const followUp = !!lastAssistant?.answer.follow_up?.chips?.length;
  const tooLong = text.length > MAX_CHARS;

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div ref={log} className="relative min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4" role="log" aria-live="polite" aria-relevant="additions" aria-busy={busy}>
        {configured === false && (
          <div className="flex gap-2.5 rounded-[12px] border border-line bg-surface-2 px-3.5 py-3 text-[13px] text-ink-2" data-testid="guide-not-configured">
            <Info size={16} className="mt-0.5 shrink-0 text-ink-3" aria-hidden />
            <p><span className="font-medium text-ink">{t("guide.notSetUp.title")}.</span> {t("guide.notSetUp.body")}</p>
          </div>
        )}
        {turns.map((turn, i) =>
          turn.role === "user" ? (
            <div key={i} data-turn="user" className="ml-auto max-w-[88%] space-y-1">
              {turn.tapped && <p className="text-right text-[11.5px] text-ink-3">{tappedText(t, turn.tapped)}</p>}
              <p className="whitespace-pre-line break-words rounded-[14px] rounded-br-[4px] bg-surface-3 px-3.5 py-2.5 text-[15px] text-ink">
                <span className="sr-only">{t("guide.you")}: </span>{turn.content}
              </p>
            </div>
          ) : (
            <div key={i} data-turn="assistant" className="max-w-full">
              <span className="sr-only">{t("guide.bot")}: </span>
              <AssistantTurn turn={turn} onField={onField} />
            </div>
          ),
        )}
        {busy && (
          <p className="flex items-center gap-2 text-sm text-ink-3" role="status">
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-heart motion-reduce:animate-none" aria-hidden />
            {turns.length ? t("guide.thinking") : t("guide.opening")}
          </p>
        )}
        {error && !busy && (
          <div role="alert" className="rounded-[12px] border border-[color:var(--heart-line)] bg-heart-soft px-3.5 py-3 text-sm text-ink">
            <p>{errorText(t, error)}</p>
            <button type="button" className="btn-secondary mt-2 !py-1.5" onClick={chat.retry}>
              <RotateCw size={14} aria-hidden /> {t("guide.errors.retry")}
            </button>
          </div>
        )}
        {!busy && chips.length > 0 && (
          <div>
            <p className="label-mono mb-1.5">{followUp ? t("guide.quickReply") : t("guide.suggested")}</p>
            <div className="flex flex-wrap gap-2">
              {chips.map((c) => (
                <button key={c} type="button" disabled={full} onClick={() => submit(c)}
                  className="rounded-full border border-line-strong bg-surface px-3 py-1.5 text-left text-[13.5px] text-ink hover:border-heart hover:text-heart disabled:opacity-50">
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}
        {full && <p className="text-sm text-ink-2">{t("guide.tooMany")}</p>}
      </div>

      <form className="border-t border-line px-4 pb-3 pt-3" onSubmit={(e) => { e.preventDefault(); submit(text); }}>
        {tapped && (
          <div className="mb-2 flex items-center gap-2 rounded-[10px] border border-line bg-surface-2 py-1 pl-3 pr-1 text-[12.5px] text-ink-2" data-testid="guide-tapped">
            <MapPin size={13} className="shrink-0 text-heart" aria-hidden />
            <span className="min-w-0 flex-1">{tappedText(t, tapped)}</span>
            <button type="button" className="btn-ghost !p-1.5" aria-label={t("guide.tapped.remove")} onClick={onClearTapped}><X size={14} aria-hidden /></button>
          </div>
        )}
        <label htmlFor={inputId} className="sr-only">{t("guide.inputLabel")}</label>
        <div className="flex items-end gap-2">
          <textarea
            id={inputId}
            ref={box}
            rows={1}
            value={text}
            maxLength={MAX_CHARS + 200}
            aria-describedby={hintId}
            aria-invalid={tooLong || undefined}
            placeholder={tapped ? t("guide.tapped.question") : t("guide.placeholder")}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!tooLong) submit(text); }
            }}
            className="field max-h-32 min-h-[44px] flex-1 resize-none !py-2.5"
          />
          <button type="submit" className="btn-primary h-11 w-11 shrink-0 !p-0" disabled={busy || full || tooLong || (!text.trim() && !tapped)} aria-label={busy ? t("guide.sending") : t("guide.send")}>
            <ArrowUp size={18} aria-hidden />
          </button>
        </div>
        <div id={hintId} className="mt-1.5 flex items-start justify-between gap-3 text-[11.5px] text-ink-3">
          <p>{tooLong ? <span className="text-danger">{t("guide.tooLong", { n: MAX_CHARS })}</span> : t("guide.privacy")}</p>
          {turns.length > 1 && (
            <button type="button" className="inline-flex shrink-0 items-center gap-1 font-medium hover:text-heart" onClick={chat.reset}>
              <RotateCcw size={12} aria-hidden /> {t("guide.startOver")}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
