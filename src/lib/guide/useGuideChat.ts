"use client";
/**
 * One conversation with the guide about one reading. Lives in the page's memory only: nothing is stored, here or on
 * the server. Every answer passes the page's own locked-facts check before it is shown.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "../cardiosense/client";
import { translate } from "../i18n";
import type { Lang, Lens } from "../prefs/prefs";
import { buildChatBody, guideChat, guideStatus, MAX_CHARS, MAX_MESSAGES, type GuideSource, type GuideTopic } from "./client";
import { guardAnswer, readingFacts, withoutMarkers } from "./facts";
import type { GuideAnswer, GuideMessage, GuideStatus, Tapped } from "./types";

export type Turn =
  | { role: "user"; content: string; tapped?: Tapped | null }
  | { role: "assistant"; answer: GuideAnswer; text: string; replaced: boolean };

export type ChatError = { kind: ApiError["kind"] | "unknown"; retryAfter: number | null };

/** The conversation without a reading, kept while the site is open so it follows you from page to page. */
let kept: Turn[] = [];

let statusOnce: Promise<GuideStatus | null> | null = null;
/** Whether a model is set up, asked once per page load (null: unknown). */
export function loadGuideStatus(): Promise<GuideStatus | null> {
  statusOnce ??= guideStatus().catch(() => {
    statusOnce = null; // ask again next time
    return null;
  });
  return statusOnce;
}
export function resetGuideStatus() {
  kept = [];
  statusOnce = null;
}

/** Check an answer; a failure shows the fixed safe sentence in the answer's language, never the text. */
export function shownAnswer(ans: GuideAnswer, src: GuideTopic, tapped: Tapped | null | undefined): { text: string; replaced: boolean } {
  if (!ans.answer) return { text: "", replaced: false };
  // help is never held back: these are the server's fixed words, and their numbers are phone numbers
  if (ans.kind === "emergency" || ans.flags?.red_flag) return { text: ans.answer, replaced: false };
  // without a reading there are no numbers of the person's to check against; the server checks every number it cites
  if (src === "general") return { text: ans.answer, replaced: false };
  const g = guardAnswer(ans.answer, readingFacts(src.analysis, { citations: ans.citations, tapped }));
  if (g.ok) return { text: ans.answer, replaced: false };
  // only the count: the answer's text and numbers are the person's health data
  console.warn(`guide: an answer failed the page's locked-facts check (${g.unknown.length} unknown number(s)) and was replaced`);
  return { text: translate(ans.language === "hinglish" ? "hinglish" : "en", "guide.replaced"), replaced: true };
}

export function toMessages(turns: Turn[]): GuideMessage[] {
  return turns.map((t) =>
    t.role === "user" ? { role: "user", content: t.content } : { role: "assistant", content: withoutMarkers(t.text) },
  );
}

export interface GuideChatState {
  turns: Turn[];
  busy: boolean;
  error: ChatError | null;
  configured: boolean | null;
  /** The newest assistant turn's suggestions. */
  chips: string[];
  full: boolean;
  send: (text: string, tapped?: Tapped | null) => void;
  retry: () => void;
  reset: () => void;
}

export function useGuideChat(src: GuideTopic | null, lens: Lens, lang: Lang, page?: string): GuideChatState {
  const [turns, setTurnsState] = useState<Turn[]>([]);
  const turnsRef = useRef<Turn[]>([]);
  const live = useRef({ src, lens, lang, page });
  live.current = { src, lens, lang, page };
  const setTurns = useCallback((t: Turn[]) => {
    turnsRef.current = t;
    if (live.current.src === "general") kept = t;
    setTurnsState(t);
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ChatError | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const last = useRef<{ turns: Turn[]; tapped: Tapped | null } | null>(null);
  const key = src === "general" ? "general" : src ? (src.kind === "demo" ? `demo:${src.id}` : src.analysis) : null;

  useEffect(() => {
    let on = true;
    void loadGuideStatus().then((s) => on && setConfigured(s ? s.configured : null));
    return () => { on = false; };
  }, []);

  const run = useCallback(async (history: Turn[], tapped: Tapped | null) => {
    const { src: s, lens: l, lang: g, page: at } = live.current;
    if (!s) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    last.current = { turns: history, tapped };
    setBusy(true);
    setError(null);
    try {
      const ans = await guideChat(buildChatBody(s, toMessages(history), l, g, tapped, at), { signal: c.signal });
      if (c.signal.aborted) return;
      const shown = shownAnswer(ans, s, tapped);
      setTurns([...history, { role: "assistant", answer: ans, ...shown }]);
      if (ans.flags?.not_configured) setConfigured(false);
    } catch (e) {
      if (c.signal.aborted) return;
      setError(e instanceof ApiError ? { kind: e.kind, retryAfter: e.retryAfterSeconds } : { kind: "unknown", retryAfter: null });
    } finally {
      if (ctrl.current === c) setBusy(false);
    }
  }, [setTurns]);

  // a new reading starts a new conversation, with the guide's greeting
  useEffect(() => {
    const before = live.current.src === "general" ? kept : [];
    setTurns(before);
    setError(null);
    if (key && !before.length) void run([], null);
    return () => ctrl.current?.abort();
  }, [key, run, setTurns]);

  const send = useCallback((text: string, tapped?: Tapped | null) => {
    const content = text.trim().slice(0, MAX_CHARS);
    if (!content) return;
    const next: Turn[] = [...turnsRef.current, { role: "user", content, tapped: tapped ?? null }];
    setTurns(next);
    void run(next, tapped ?? null);
  }, [run, setTurns]);

  const retry = useCallback(() => {
    if (last.current) void run(last.current.turns, last.current.tapped);
  }, [run]);

  const reset = useCallback(() => {
    setTurns([]);
    void run([], null);
  }, [run, setTurns]);

  const chips = useMemo(() => {
    const a = [...turns].reverse().find((t) => t.role === "assistant");
    if (!a || a.role !== "assistant") return [];
    return a.answer.follow_up?.chips?.length ? a.answer.follow_up.chips : a.answer.chips ?? [];
  }, [turns]);

  return { turns, busy, error, configured, chips, full: turns.length >= MAX_MESSAGES - 1, send, retry, reset };
}
