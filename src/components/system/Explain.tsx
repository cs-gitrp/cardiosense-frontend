"use client";
/** Tap to explain: words like QRS, PR or QTc in running text become small buttons that open their plain meaning. The
 *  meanings are CardioBot's own glossary (src/lib/glossary.json), so every page and CardioBot say the same thing.
 *  Only the first mention of each term in a block is marked, so a paragraph never turns into a row of links. */
import "./explain.css";
import { useEffect, useId, useRef, useState } from "react";
import glossary from "@/lib/glossary.json";

type Id = keyof typeof glossary.terms;
const NAME: Record<Id, string> = { heart_rate: "Heart rate", pr: "PR interval", qrs: "QRS", qt: "QT interval", qtc: "QTc", axis: "Axis", st: "ST segment", auc: "AUC" };
/** What counts as a mention. Abbreviations match their capital letters only, so "pr" inside a word never does. */
const FIND: [Id, RegExp][] = [
  ["qtc", /\bQTc\b/], ["qt", /\bQT(?: interval)?\b/], ["qrs", /\bQRS\b/], ["pr", /\bPR(?: interval)?\b/], ["st", /\bST(?: segment)?\b/],
  ["auc", /\bAUC\b/], ["axis", /\b(?:QRS )?axis\b/i], ["heart_rate", /\bheart rate\b/i],
];

/** Text with the first mention of each known term made explainable. */
export function Explain({ children }: { children: string }) {
  const parts: React.ReactNode[] = [];
  let rest = children, done = new Set<Id>(), k = 0;
  for (;;) {
    let best: { id: Id; i: number; len: number } | null = null;
    for (const [id, rx] of FIND) {
      if (done.has(id)) continue;
      const m = rx.exec(rest);
      if (m && (!best || m.index < best.i)) best = { id, i: m.index, len: m[0].length };
    }
    if (!best) break;
    if (best.i) parts.push(rest.slice(0, best.i));
    parts.push(<Term key={k++} id={best.id}>{rest.slice(best.i, best.i + best.len)}</Term>);
    // a QTc mention also covers QT, and "QRS axis" covers QRS: one tap target per idea
    done = new Set([...Array.from(done), best.id, ...(best.id === "qtc" ? ["qt" as Id] : []), ...(best.id === "axis" && /QRS/.test(rest.slice(best.i, best.i + best.len)) ? ["qrs" as Id] : [])]);
    rest = rest.slice(best.i + best.len);
  }
  if (rest) parts.push(rest);
  return <>{parts}</>;
}

export function Term({ id, children }: { id: Id; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null), tip = useRef<HTMLSpanElement>(null), [pos, setPos] = useState<{ x: number; y: number; up: boolean } | null>(null);
  const uid = useId();
  useEffect(() => {
    if (!open) return;
    const r = btn.current!.getBoundingClientRect(), up = r.bottom + 220 > window.innerHeight;
    setPos({ x: Math.min(Math.max(12, r.left + r.width / 2 - 160), window.innerWidth - 332), y: up ? r.top - 10 : r.bottom + 10, up });
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !tip.current?.contains(e.target as Node) && e.target !== btn.current) { setOpen(false); if (e instanceof KeyboardEvent) btn.current?.focus(); } };
    const away = () => setOpen(false);
    document.addEventListener("keydown", close); document.addEventListener("pointerdown", close); window.addEventListener("scroll", away, { passive: true });
    return () => { document.removeEventListener("keydown", close); document.removeEventListener("pointerdown", close); window.removeEventListener("scroll", away); };
  }, [open]);
  return (
    <>
      <button ref={btn} type="button" className="term" aria-expanded={open} aria-controls={uid} onClick={() => setOpen((o) => !o)}>{children}</button>
      {open && pos && (
        <span ref={tip} id={uid} role="note" className="term-tip" data-up={pos.up || undefined} style={{ left: pos.x, top: pos.y }}>
          <b>{NAME[id]}</b>
          {glossary.terms[id].en}
        </span>
      )}
    </>
  );
}
