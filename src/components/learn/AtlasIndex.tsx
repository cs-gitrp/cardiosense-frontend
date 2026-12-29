"use client";
/** The heart atlas as a field guide: every finding is its own real heartbeat, all at one scale, in chapters. You find one
 *  by looking; typing lets the beats that don't match fall flat before the list closes up. */
import Link from "next/link";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { FINDINGS, aboutFinding, type Finding } from "@/lib/cardiosense/findings";
import { GROUPS, type Group } from "@/lib/cardiosense/findings/library";
import { count, firstSentence, nameFor, prevalenceFor, share } from "@/lib/cardiosense/findings/atlas";
import { learnHref } from "@/lib/cardiosense/findings/slug";
import { useT } from "@/lib/i18n/useT";
import { useLang, useLens } from "@/lib/prefs/useLens";
import { useReducedMotion } from "@/components/see/hooks";
import { CHAPTERS, loadBeats, specimenFor, type Beat } from "./beats";
import { Bundle } from "./Bundle";
import { Trace } from "./Trace";
import { WaysOn } from "./WaysOn";
import "./learn.css";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Everything a search can match: the name, the code, both plain texts and the group's names. */
function haystack(f: Finding): string {
  const g = GROUPS[f.group];
  return fold([nameFor(f.code), f.code, f.me.en, f.me.hinglish, g.en, g.hinglish].join(" "));
}

export function matches(f: Finding, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const h = haystack(f);
  return words.every((w) => h.includes(w));
}

const FALL = 600;   // ms a beat takes to fall flat and fade before its place closes up

function Entry({ f, beat, on, out, gone, onPoint }: { f: Finding; beat: Beat | undefined; on: boolean; out: boolean; gone: boolean; onPoint: (code: string | null) => void }) {
  const lens = useLens(), lang = useLang(), t = useT(), p = prevalenceFor(f.code);
  return (
    <li className="lx-spec" data-code={f.code} data-on={on ? "" : undefined} data-out={out ? "" : undefined} aria-hidden={out || undefined} hidden={gone && out} data-room={specimenFor(f.code)?.room ?? "one"}>
      <Link href={learnHref(f.code)} tabIndex={out ? -1 : undefined} onPointerEnter={(e) => { if (e.pointerType === "mouse") onPoint(f.code); }} onFocus={() => onPoint(f.code)} onBlur={() => onPoint(null)}>
        <Trace code={f.code} beat={beat} on={on && !out} flat={out} />
        <span className="lx-label">
          <b>{nameFor(f.code)}</b>
          <span className="lx-lead font-mono" aria-hidden>{specimenFor(f.code)?.lead}</span>
          {lens === "clinician" && <i className="font-mono">{f.code}</i>}
          <span>{firstSentence(aboutFinding(f, lang))}</span>
          {lens !== "me" && p && (
            <span className="lx-count">
              {t("learn.index.records", { n: count(p.records) })}
              {lens === "clinician" && <>, {share(p.share)}</>}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

/** The chapter whose text is being read, for the bar. */
function useChapter() {
  const [at, setAt] = useState<Group | null>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setAt(e.target.id as Group); }, { rootMargin: "-30% 0px -68% 0px" });
    box.current.querySelectorAll(".lx-chapter").forEach((x) => io.observe(x));
    return () => io.disconnect();
  }, []);
  return { at, box };
}

/** The trace that runs when nothing is pointed at: on a phone the one in the middle of the screen, otherwise the strip
 *  that opens the chapter in view. */
function useCentred(box: React.RefObject<HTMLDivElement>) {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    if (!box.current || typeof IntersectionObserver === "undefined") return;
    const hover = window.matchMedia?.("(hover: hover)").matches, edge = hover ? "-25%" : "-46%";
    const io = new IntersectionObserver((es) => {
      for (const e of es) { const c = (e.target as HTMLElement).dataset.code ?? null; if (e.isIntersecting) setCode(c); else setCode((was) => (was === c ? null : was)); }
    }, { rootMargin: `${edge} 0px ${edge} 0px` });
    box.current.querySelectorAll(hover ? ".lx-spec[data-room=full]" : ".lx-spec").forEach((x) => io.observe(x));
    return () => io.disconnect();
  }, [box]);
  return code;
}

export function AtlasIndex() {
  const t = useT(), lang = useLang(), reduced = useReducedMotion(), searchId = useId();
  const [q, setQ] = useState(""), [beats, setBeats] = useState<Record<string, Beat> | null>(null), [point, setPoint] = useState<string | null>(null);
  const [gone, setGone] = useState<Set<string>>(new Set());   // beats that fell flat and have given up their places
  const shown = useMemo(() => new Set(FINDINGS.filter((f) => matches(f, q)).map((f) => f.code)), [q]);
  const { at, box } = useChapter(), centred = useCentred(box), nav = useRef<HTMLElement>(null);
  useEffect(() => { const a = nav.current?.querySelector<HTMLElement>("[aria-current]"); if (a) nav.current?.scrollTo?.({ left: a.offsetLeft - 20, behavior: "smooth" }); }, [at]);   // on a phone the chapter names slide to the one being read
  const [lost, setLost] = useState(false), load = useCallback(() => { setLost(false); loadBeats().then(setBeats).catch(() => setLost(true)); }, []);   // without its traces the guide still reads, and says so
  useEffect(load, [load]);

  // what stays slides into the places left behind: remember where everything was, then play the difference
  const was = useRef<Map<Element, number> | null>(null), closing = useRef(false);
  const remember = useCallback(() => {
    was.current = new Map(Array.from(box.current?.querySelectorAll(".lx-spec:not([hidden]), .lx-head") ?? [], (el) => [el, el.getBoundingClientRect().top]));
  }, [box]);
  useEffect(() => {
    const id = setTimeout(() => { remember(); closing.current = true; setGone(new Set(FINDINGS.filter((f) => !shown.has(f.code)).map((f) => f.code))); }, reduced ? 0 : FALL);
    return () => clearTimeout(id);
  }, [shown, reduced, remember]);
  useLayoutEffect(() => {
    const from = was.current, shut = closing.current; was.current = null; closing.current = false;
    if (!from || !box.current) return;
    const top = box.current.getBoundingClientRect().top;
    if (shut && gone.size && top < 0) window.scrollTo({ top: top + window.scrollY - 136, behavior: "instant" as ScrollBehavior });   // searched from far down: back up to the first match, under the bar
    if (reduced) return;
    from.forEach((y, el) => {
      const now = el.getBoundingClientRect(), gap = Math.max(-260, Math.min(260, y - now.top));
      if (now.height && Math.abs(gap) > 2 && now.top < innerHeight && el.animate) el.animate([{ transform: `translateY(${gap}px)` }, { transform: "none" }], { duration: 620, easing: "cubic-bezier(.16, 1, .3, 1)" });
    });
  }, [gone, shown, reduced, box]);

  const search = (v: string) => { remember(); setQ(v); };
  const running = point ?? centred;

  return (
    <div className="lx">
      <header className="lx-open">
        <div className="lx-say">
          <p className="kick">{t("learn.index.title")}</p>
          <h1 className="display-xl">{t("learn.index.heading", { n: FINDINGS.length })}</h1>
          <p className="lede">{t("learn.index.intro")}</p>
        </div>
        <Bundle beats={beats} shown={shown} onOpen={(c) => box.current?.querySelector<HTMLElement>(`[data-code="${c}"] a`)?.click()} />
      </header>

      <div className="lx-bar">
        <div className="lx-search">
          <label htmlFor={searchId} className="sr-only">{t("learn.index.searchLabel")}</label>
          <Search size={17} aria-hidden />
          <input id={searchId} type="search" value={q} onChange={(e) => search(e.target.value)} placeholder={t("learn.index.searchPlaceholder")} autoComplete="off" />
          {q && <button type="button" onClick={() => search("")} aria-label={t("learn.index.clear")}><X size={17} aria-hidden /></button>}
        </div>
        <nav ref={nav} aria-label={t("learn.index.chapters")}>
          {CHAPTERS.map(({ group, items }) => {
            const none = !items.some((f) => shown.has(f.code));
            return <a key={group} href={`#${group}`} aria-current={at === group ? "true" : undefined} data-none={none ? "" : undefined} aria-disabled={none || undefined}>{GROUPS[group][lang]}</a>;
          })}
        </nav>
        <p role="status" aria-live="polite" data-all={shown.size === FINDINGS.length ? "" : undefined}>{t("learn.index.results", { n: shown.size, total: FINDINGS.length })}</p>
      </div>

      {lost && <div className="lx-lost" role="alert"><p>{t("learn.index.tracesFailed")}</p><button type="button" className="btn-secondary" onClick={load}>{t("learn.examples.retry")}</button></div>}

      {shown.size === 0 && (
        <div className="lx-none">
          <svg viewBox="0 0 1000 8" preserveAspectRatio="none" aria-hidden><path d="M0 4H1000" vectorEffect="non-scaling-stroke" /></svg>
          <p className="display-m">{t("learn.index.noMatch", { q })}</p>
          <button type="button" className="btn-secondary" onClick={() => search("")}>{t("learn.index.clear")}</button>
        </div>
      )}

      <div ref={box} className="lx-chapters" onPointerLeave={(e) => { if (e.pointerType === "mouse") setPoint(null); }}>
        {CHAPTERS.map(({ group, items }, i) => {
          const left = items.filter((f) => shown.has(f.code)).length;
          return (
            <section key={group} id={group} className="lx-chapter" aria-labelledby={`grp-${group}`} aria-hidden={!left || undefined} data-out={left ? undefined : ""} hidden={!left && items.every((f) => gone.has(f.code))}>
              <div className="lx-head">
                <h2 id={`grp-${group}`}>{GROUPS[group][lang]} <span>{left}</span></h2>
                <p>{t(`learn.groupBlurb.${group}`)}</p>
                {i === 0 && <p className="lx-scale">{t("learn.index.scale")}</p>}
              </div>
              <div className="lx-body">
                <ul className="lx-list">
                  {items.map((f) => <Entry key={f.code} f={f} beat={beats?.[f.code]} on={running === f.code} out={!shown.has(f.code)} gone={gone.has(f.code)} onPoint={setPoint} />)}
                </ul>
              </div>
            </section>
          );
        })}
      </div>

      <WaysOn beat={beats?.NORM} />
      <p className="lx-credit"><a href="https://doi.org/10.13026/kfzx-aw45" target="_blank" rel="noopener noreferrer">{t("learn.examples.credit")}</a></p>
    </div>
  );
}
