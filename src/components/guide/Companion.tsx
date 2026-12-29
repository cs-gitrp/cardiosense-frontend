"use client";
/** CardioBot on every page: a small face in the corner that knows where you are. Opened, it sits on top of its own sheet
 *  and talks while the page stays usable underneath. Readings have their own CardioBot (it knows the reading), and the
 *  CardioBot page is all conversation, so it steps aside there. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Maximize2, X } from "lucide-react";
import { ROOMS } from "@/components/layout/links";
import { scrollIntent } from "@/lib/scrollIntent";
import { useGuideChat } from "@/lib/guide/useGuideChat";
import { useLang, useLens } from "@/lib/prefs/useLens";
import { Bot, type Mood } from "./Bot";
import { GuideChat } from "./GuideChat";

const placeOf = (path: string) => ROOMS.flatMap((r) => r.places).filter((p) => path === p.href || path.startsWith(`${p.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
/** The page's name in the site's own words, from the longest matching address. */
export const placeName = (path: string): string | null => (path === "/" ? "Home" : placeOf(path)?.name ?? null);
/** What the server is told: the public page only, never the address of someone's saved or shared reading. */
export const publicPage = (path: string): string | undefined => (path === "/" ? "/" : placeOf(path)?.href);

export function Companion() {
  const path = usePathname(), lens = useLens(), lang = useLang();
  const [open, setOpen] = useState(false), [started, setStarted] = useState(false), [mood, setMood] = useState<Mood>("idle");
  const chat = useGuideChat(started ? "general" : null, lens, lang, publicPage(path));
  const button = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null);
  const [low, setLow] = useState(false);
  const away = path === "/guide" || path.endsWith("/print") || path.startsWith("/r/");

  useEffect(() => { if (away) setOpen(false); }, [away]);
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector("textarea")?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && box.current?.contains(document.activeElement)) { e.preventDefault(); setOpen(false); button.current?.focus(); } };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open]);

  // while you read down it slips out of the way, like the header; turning back, or stopping at the end, brings it back
  useEffect(() => {
    const intent = scrollIntent(24);
    const on = () => { const d = intent(), end = window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 80; if (end || window.scrollY < 80 || d < 0) setLow(false); else if (d > 0) setLow(true); };
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  if (away) return null;
  const name = placeName(path);
  return (
    <div className="co" data-open={open || undefined} data-low={(low && !open) || undefined}>
      {open && (
        <div ref={box} id="companion" role="dialog" aria-label="CardioBot" className="co-sheet">
          <div className="co-head">
            <div><p className="title-item">CardioBot</p>{name && <p>On this page: {name}</p>}</div>
            <Link href="/guide" aria-label="Open CardioBot on its own page" title="Open on its own page"><Maximize2 size={17} aria-hidden /></Link>
            <button type="button" aria-label="Close CardioBot" onClick={() => { setOpen(false); button.current?.focus(); }}><X size={19} aria-hidden /></button>
          </div>
          <GuideChat chat={chat} general onMood={setMood} className="min-h-0 flex-1" />
        </div>
      )}
      <button ref={button} type="button" className="co-face" aria-expanded={open} aria-controls="companion" aria-label={open ? "Close CardioBot" : "Ask CardioBot"} onClick={() => { setStarted(true); setOpen((o) => !o); }}>
        <Bot mood={open ? mood : "idle"} size={64} />
        <span aria-hidden>Ask me</span>
      </button>
    </div>
  );
}
