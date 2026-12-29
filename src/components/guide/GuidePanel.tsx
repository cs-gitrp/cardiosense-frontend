"use client";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { AskPoint } from "@/components/ecg";
import type { GuideSource } from "@/lib/guide/client";
import { showField } from "@/lib/guide/highlight";
import type { Tapped } from "@/lib/guide/types";
import { useGuideChat } from "@/lib/guide/useGuideChat";
import { waveAt } from "@/lib/guide/wave";
import { lostBeats } from "@/lib/see";
import type { Key } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { useLang, useLens } from "@/lib/prefs/useLens";
import { Bot, type Mood } from "./Bot";
import { GuideChat } from "./GuideChat";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** The guide over the page: a drawer on the right on wide screens, a bottom sheet on phones. Modal: focus stays
 * inside, Escape and the backdrop close it, focus goes back to what opened it. */
export function GuidePanel({ open, onClose, title, mood = "idle", children }: { open: boolean; onClose: () => void; title: string; mood?: Mood; children: React.ReactNode }) {
  const t = useT();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const el = box.current;
    (el?.querySelector<HTMLElement>("textarea") ?? el)?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close.current(); return; }
      if (e.key !== "Tab" || !el) return;
      const list = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((x) => x.getClientRects().length > 0 || !x.closest("[hidden]"));
      if (!list.length) return;
      const a = list[0], z = list[list.length - 1];
      if (!el.contains(document.activeElement)) { e.preventDefault(); a.focus(); }
      else if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener("keydown", key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="gd-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} className="gd">
        <div className="gd-head">
          <Bot mood={mood} size={52} />
          <div><h2 id={id} className="title-item">{t("guide.title")}</h2><p>{title}</p></div>
          <button type="button" onClick={onClose} aria-label={t("guide.close")}><X size={20} aria-hidden /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Point and ask: what the trace's "Ask about this" button says for a point. */
export function useAskLabel(src: GuideSource | null) {
  const t = useT();
  return useCallback((p: AskPoint) => {
    const w = src ? waveAt(src.analysis.display, src.analysis.measurements, p.lead, p.tMs) : "";
    return w ? t("guide.ask.wave", { wave: t(`guide.waves.${w}` as Key), lead: p.lead }) : t("guide.ask.point", { lead: p.lead });
  }, [src, t]);
}

export function tappedFrom(src: GuideSource, p: AskPoint): Tapped {
  return { lead: p.lead, t_ms: p.tMs, wave: waveAt(src.analysis.display, src.analysis.measurements, p.lead, p.tMs) };
}

/** The guide on a reading: the launcher, the panel and the conversation (kept while the page is open). */
export function useGuideDock(src: GuideSource, title: string) {
  const t = useT();
  const lens = useLens();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const [started, setStarted] = useState(false);
  const [mood, setMood] = useState<Mood>("idle");
  const [tapped, setTapped] = useState<Tapped | null>(null);
  // the conversation starts (and the greeting is asked for) the first time the guide is opened
  const chat = useGuideChat(started ? src : null, lens, lang);
  const openWith = useCallback((p?: AskPoint) => {
    if (p) setTapped(tappedFrom(src, p));
    setStarted(true);
    setOpen(true);
  }, [src]);
  // ask(q): open the guide and ask q once the greeting is in (sending earlier would be replaced by the greeting)
  const [pending, setPending] = useState<string | null>(null);
  const { busy, turns, error, send } = chat;
  useEffect(() => {
    if (pending && started && !busy && (turns.length || error)) { send(pending); setPending(null); }
  }, [pending, started, busy, turns.length, error, send]);
  const ask = useCallback((q: string) => { setPending(q); setStarted(true); setOpen(true); }, []);
  const onField = useCallback((field: string) => {
    setOpen(false);
    // after the panel has gone and the page can scroll again
    window.setTimeout(() => showField(field), 60);
  }, []);
  const lost = useMemo(() => lostBeats(src.analysis), [src]);
  const onLadder = useCallback(() => {
    setOpen(false);
    window.setTimeout(() => document.getElementById("see-ladder")?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 60);
  }, []);
  const launcher = (
    <button type="button" onClick={() => openWith()} data-testid="guide-launcher"
      className="btn-primary guide-launch">
      <Bot size={26} /> <span>{t("guide.open")}</span>
    </button>
  );
  const panel = (
    <GuidePanel open={open} onClose={() => setOpen(false)} title={title} mood={mood}>
      <GuideChat chat={chat} onMood={setMood} tapped={tapped} onClearTapped={() => setTapped(null)} onField={onField} lost={lost} onLadder={onLadder} className="min-h-0 flex-1" />
    </GuidePanel>
  );
  return { openWith, ask, launcher, panel, chat };
}
