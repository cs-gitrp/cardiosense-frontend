"use client";
import "./guide.css";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUp, ExternalLink, Info, MapPin, Phone, RotateCcw, RotateCw, X } from "lucide-react";
import type { LostBeats } from "@/lib/see";
import { citationTarget, citationText, rulesFirst, segments } from "@/lib/guide/citations";
import type { Citation, GuideAnswer, Tapped } from "@/lib/guide/types";
import type { ChatError, GuideChatState, Turn } from "@/lib/guide/useGuideChat";
import { MAX_CHARS } from "@/lib/guide/client";
import { useT } from "@/lib/i18n/useT";
import { cn } from "@/lib/utils";
import type { Mood } from "./Bot";
import { ReadAloud, SpeakButton } from "./voice";

type T = ReturnType<typeof useT>;
type Said = Extract<Turn, { role: "assistant" }>;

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
  if (target.type === "field" && onField) return <button type="button" className={className} aria-label={`${label} (${t("guide.onPage")})`} onClick={() => onField(target.field)}>{children}</button>;
  if (target.type === "page") return <Link href={target.href} className={className} aria-label={label}>{children}</Link>;
  if (target.type === "external") return <a href={target.href} target="_blank" rel="noopener noreferrer" className={className} aria-label={`${label} (${t("guide.newTab")})`}>{children}</a>;
  return <span className={className} data-plain title={label}>{children}</span>;
}

/** The answer's text with its [n] markers as small links. A new answer is written from the top down, at reading pace. */
function AnswerText({ text, citations, onField, fresh }: { text: string; citations: Citation[]; onField?: (f: string) => void; fresh?: boolean }) {
  const byRef = new Map(citations.map((c) => [c.ref, c]));
  return (
    <p className="gc-text" data-fresh={fresh || undefined} style={{ ["--write" as string]: `${writing(text)}ms` }}>
      {segments(text).map((s, i) =>
        "text" in s ? <span key={i}>{s.text}</span> : (
          <sup key={i}>{"\u2060"}
            {s.refs.map((r) => {
              const c = byRef.get(r);
              return c ? <Cite key={r} c={c} onField={onField} className="gc-ref">{r}</Cite> : <span key={r} className="gc-ref" data-plain>{r}</span>;
            })}
          </sup>
        ),
      )}
    </p>
  );
}

/** How long an answer takes to write itself out: quick, and never a wait. */
export const writing = (text: string) => Math.min(2200, 350 + text.length * 7);

/** What an answer stands on, beside it: the reading's own values, the atlas, a guideline, a page of this site. */
function Sources({ citations, onField }: { citations: Citation[]; onField?: (f: string) => void }) {
  const t = useT();
  if (!citations.length) return null;
  return (
    <div className="gc-proof">
      <p>{t("guide.sources")}</p>
      <ol>
        {citations.map((c) => {
          const target = citationTarget(c);
          return (
            <li key={c.ref}>
              <i aria-hidden>{c.ref}</i>
              <Cite c={c} onField={onField}>
                {citationText(c)}
                {target.type === "external" && <ExternalLink size={12} aria-hidden />}
                {target.type === "field" && onField && <MapPin size={12} aria-hidden />}
              </Cite>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Help comes first. The words are the server's; for someone thinking of ending their life the line that listens comes
 *  before the ambulance, and the card doesn't shout. */
function EmergencyCard({ text, care }: { text: string; care?: string | null }) {
  const t = useT(), self = care === "self_harm";
  const call = (n: string, words: string, note: string, quiet?: boolean) => (
    <div><a href={`tel:${n}`} data-quiet={quiet || undefined}><Phone size={20} aria-hidden /> {words}</a><small>{note}</small></div>
  );
  return (
    <div role="alert" className="gc-help" data-care={care || undefined} data-testid="guide-emergency">
      <p className="title-sub">{self ? "You don’t have to be alone with this" : t("guide.emergency.title")}</p>
      <p>{text}</p>
      {self && call("14416", "Call 14416", "Tele MANAS: free, day and night, someone to talk to")}
      {call("112", t("guide.emergency.call", { number: "112" }), self ? "If you are in danger right now" : t("guide.emergency.callHint"), self)}
    </div>
  );
}

/** What a fixed rule found, before a word of anything else: these sentences are written by people and checked against a
 *  published source, so they stand even when the rest of an answer is held back. */
function RuleFirst({ rules }: { rules: Citation[] }) {
  return (
    <div className="gc-rule" data-testid="guide-rule">
      <p>Before anything else</p>
      {rules.map((c) => (
        <div key={c.ref}>
          <b>{c.says}</b>
          <small>A fixed safety rule says this, not the AI.{c.url && /^https:\/\//i.test(c.url) && <> It follows <a href={c.url} target="_blank" rel="noopener noreferrer">{c.label ?? "this guideline"}<ExternalLink size={12} aria-hidden /></a></>}</small>
        </div>
      ))}
    </div>
  );
}

/** The page has seen the dropped beats in the trace itself; the answer only knows what the models called. */
const blocks = (c: Citation) => /(?:^|\.)[23]AVB$/.test(c.code ?? c.field ?? "");
function TraceToo({ lost, onLadder }: { lost: LostBeats; onLadder?: () => void }) {
  return (
    <p className="gc-trace">
      <b>The trace shows it too.</b> {lost.lost === 1 ? "One signal" : `${lost.lost} signals`} out of {lost.of} from the upper chambers got no beat in {lost.seconds} seconds.{onLadder && <> <button type="button" onClick={onLadder}>See them one by one</button></>}
    </p>
  );
}

function AssistantTurn({ turn, onField, fresh, onVoice, lost, onLadder }: { onLadder?: () => void; turn: Said; onField?: (f: string) => void; fresh: boolean; onVoice?: (on: boolean) => void; lost?: LostBeats | null }) {
  const t = useT();
  const a: GuideAnswer = turn.answer;
  const flags = a.flags ?? ({} as GuideAnswer["flags"]);
  if (a.kind === "emergency" || flags.red_flag) return <EmergencyCard text={turn.text} care={flags.care} />;
  const cites = a.citations ?? [], fixed = cites.filter((c) => c.kind === "safety" && c.says);
  // an answer held back by the page's own check keeps its rules: they are fixed sentences, not the part that failed
  const { rules, rest } = turn.replaced ? { rules: fixed, rest: turn.text } : rulesFirst(turn.text, cites);
  const others = cites.filter((c) => !rules.includes(c));
  const label = flags.refused ? t("guide.refusal") : a.kind === "off_topic" || flags.off_topic ? t("guide.offTopic") : null;
  return (
    <div className="gc-said" data-kind={a.kind}>
      <div>
        {rules.length > 0 && <RuleFirst rules={rules} />}
        {label && <p className="gc-label">{label}</p>}
        {rest && <AnswerText text={rest} citations={turn.replaced ? [] : others} onField={onField} fresh={fresh} />}
        {lost && !turn.replaced && cites.some(blocks) && <TraceToo lost={lost} onLadder={onLadder} />}
        {flags.fallback_used && !flags.not_configured && !turn.replaced && cites.some((c) => c.kind === "reading") && <p className="gc-fine">{t("guide.fromFacts")}</p>}
        {turn.text && <ReadAloud text={turn.text} onSpeaking={onVoice} />}
      </div>
      {!turn.replaced && <Sources citations={others} onField={onField} />}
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
  /** What CardioBot is doing, for its face. */
  onMood?: (m: Mood) => void;
  /** Room for the sources beside the answers (the CardioBot page). */
  wide?: boolean;
  /** Talking about hearts and the site, with no reading attached. */
  general?: boolean;
  /** Beats the page has seen go missing in this reading's trace. */
  lost?: LostBeats | null;
  /** Goes to the drawing of those beats, where the page has it. */
  onLadder?: () => void;
  /** Beside the message box: attach a reading, for instance. */
  tools?: React.ReactNode;
  autoFocus?: boolean;
  className?: string;
}

/** The conversation: greeting, answers with their proof, follow-up chips, and the message box. */
export function GuideChat({ chat, tapped, onClearTapped, onField, onMood, wide, general, tools, autoFocus, className, lost, onLadder }: GuideChatProps) {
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

  // only an answer that arrives while you watch writes itself; reopening an old conversation shows it whole
  const seen = useRef(turns.length), lastTurn = turns[turns.length - 1], freshAt = turns.length > seen.current && lastTurn?.role === "assistant" ? turns.length - 1 : -1;
  const newest = useMemo(() => freshAt, [turns.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { seen.current = turns.length; }, [turns.length]);

  // keep the newest message in view: inside its own box, or (on the CardioBot page) by scrolling the page itself
  useEffect(() => {
    const el = log.current;
    if (!el) return;
    const all = el.querySelectorAll<HTMLElement>("[data-turn]"), last = all[all.length - 1];
    if (wide) { if (turns.length > 1) (busy ? el.lastElementChild : last)?.scrollIntoView?.({ block: busy ? "end" : "center", behavior: "smooth" }); return; }
    // a new answer is read from its start; anything else (a question sent, the wait) shows the end
    el.scrollTop = !busy && last?.dataset.turn === "assistant" ? Math.max(0, last.offsetTop - 16) : el.scrollHeight;
  }, [turns.length, busy, error, wide]);

  // its face follows the conversation
  const typing = text.trim().length > 0, mood = useRef(onMood); mood.current = onMood;
  useEffect(() => {
    const last = turns[turns.length - 1], a = last?.role === "assistant" ? last.answer : null;
    if (busy) { mood.current?.("think"); return; }
    if (a && (a.kind === "emergency" || a.flags?.red_flag)) { mood.current?.("care"); return; }
    if (typing) { mood.current?.("listen"); return; }
    if (error || a?.flags?.refused) { mood.current?.("no"); return; }
    if (newest >= 0 && last?.role === "assistant") { mood.current?.("talk"); const id = window.setTimeout(() => mood.current?.("idle"), writing(last.text)); return () => window.clearTimeout(id); }
    mood.current?.("idle");
  }, [turns, busy, error, typing, newest]);

  const submit = (value: string) => {
    const v = value.trim() || (tapped ? t("guide.tapped.question") : "");
    if (!v || busy || full) return;
    chat.send(v, tapped ?? null);
    setText("");
    onClearTapped?.();
    box.current?.focus({ preventScroll: true });
  };
  const lastAssistant = [...turns].reverse().find((x) => x.role === "assistant") as Said | undefined;
  const followUp = !!lastAssistant?.answer.follow_up?.chips?.length;
  const tooLong = text.length > MAX_CHARS;

  return (
    <div className={cn("gc", className)} data-wide={wide || undefined}>
      <div ref={log} className="gc-log" role="log" aria-live="polite" aria-relevant="additions" aria-busy={busy} tabIndex={wide ? undefined : 0}>
        {configured === false && (
          <div className="gc-note" data-testid="guide-not-configured">
            <Info size={16} aria-hidden />
            <p><b>{t("guide.notSetUp.title")}.</b> {general ? "Answers come straight from CardioSense's own library: shorter, but checked the same way." : t("guide.notSetUp.body")}</p>
          </div>
        )}
        {turns.map((turn, i) =>
          turn.role === "user" ? (
            <div key={i} data-turn="user" className="gc-you">
              {turn.tapped && <small>{tappedText(t, turn.tapped)}</small>}
              <p><span className="sr-only">{t("guide.you")}: </span>{turn.content}</p>
            </div>
          ) : (
            <div key={i} data-turn="assistant" className="gc-bot">
              <span className="sr-only">{t("guide.bot")}: </span>
              <AssistantTurn turn={turn} onField={onField} lost={lost} onLadder={onLadder} fresh={i === newest} onVoice={(on) => onMood?.(on ? "talk" : "idle")} />
            </div>
          ),
        )}
        {busy && (
          <p className="gc-wait" role="status">
            <svg viewBox="0 0 120 24" aria-hidden><path d="M0 14H38C41 14 42 10 45 10S49 14 52 14H56L58 17L62 3L66 21L68 14H76C80 14 82 8 86 8S92 14 96 14H120" pathLength={100} /></svg>
            {turns.length ? (general ? "Looking it up" : t("guide.thinking")) : t("guide.opening")}
          </p>
        )}
        {error && !busy && (
          <div role="alert" className="gc-error">
            <p>{errorText(t, error)}</p>
            <button type="button" className="btn-secondary" onClick={chat.retry}><RotateCw size={15} aria-hidden /> {t("guide.errors.retry")}</button>
          </div>
        )}
        {!busy && chips.length > 0 && (
          <div className="gc-chips" data-reply={followUp || undefined}>
            <p>{followUp ? t("guide.quickReply") : t("guide.suggested")}</p>
            <div>{chips.map((c) => <button key={c} type="button" disabled={full} onClick={() => submit(c)}>{c}</button>)}</div>
          </div>
        )}
        {full && <p className="gc-fine">{t("guide.tooMany")}</p>}
      </div>

      <form className="gc-ask" onSubmit={(e) => { e.preventDefault(); submit(text); }}>
        {tapped && (
          <div className="gc-tapped" data-testid="guide-tapped">
            <MapPin size={14} aria-hidden /><span>{tappedText(t, tapped)}</span>
            <button type="button" aria-label={t("guide.tapped.remove")} onClick={onClearTapped}><X size={15} aria-hidden /></button>
          </div>
        )}
        <label htmlFor={inputId} className="sr-only">{t("guide.inputLabel")}</label>
        <div className="gc-line">
          <textarea
            id={inputId}
            ref={box}
            rows={1}
            value={text}
            maxLength={MAX_CHARS + 200}
            aria-describedby={hintId}
            aria-invalid={tooLong || undefined}
            placeholder={tapped ? t("guide.tapped.question") : general ? "Ask about hearts or this site" : t("guide.placeholder")}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!tooLong) submit(text); }
            }}
          />
          <SpeakButton onText={(v) => setText(v)} onListening={(on) => onMood?.(on ? "listen" : "idle")} />
          <button type="submit" className="gc-send" disabled={busy || full || tooLong || (!text.trim() && !tapped)} aria-label={busy ? t("guide.sending") : t("guide.send")}>
            <ArrowUp size={20} aria-hidden />
          </button>
        </div>
        <div id={hintId} className="gc-under">
          {tools}
          <p>{tooLong ? <span className="text-danger">{t("guide.tooLong", { n: MAX_CHARS })}</span> : general ? "Not kept: the server stores nothing, and this conversation is gone when you close the site." : t("guide.privacy")}</p>
          {turns.length > 1 && <button type="button" onClick={chat.reset}><RotateCcw size={13} aria-hidden /> {t("guide.startOver")}</button>}
        </div>
      </form>
    </div>
  );
}
