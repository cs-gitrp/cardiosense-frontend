"use client";
/** One long strip of ECG paper through a person's life. Every saved reading sits on it as its own real beats; the line
 *  between two readings is measured off like the gap between two beats, and opens their comparison. The pen rests at
 *  today, on the right; pulling the paper goes back in time. Watch ECGs run as a thread of ticks under the paper. */
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Check, Trash2, Watch } from "lucide-react";
import { useReducedMotion } from "@/components/see/hooks";
import { StripRow } from "@/components/watch/parts";
import { modelLabel } from "@/lib/cardiosense/reading";
import { dateKey } from "@/lib/keep/store";
import type { ReadingMeta } from "@/lib/keep/types";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import type { StripMeta } from "@/lib/watch/types";
import { DAY, gapText } from "./ago";
import { Beat } from "./Beat";
import { SPEED, useDigest } from "./beats";
import { Dialog } from "./Dialog";
import { StripMap } from "./StripMap";
import { SymptomChips } from "./Symptoms";
import { KeyNumbers, useOwnName, useWhen } from "./Timeline";
import { useDrag } from "./useDrag";
import { formatDay, todayIso } from "./useKeep";

const noon = (day: string) => Date.parse(`${day}T12:00:00`);
/** Long gaps are folded: ten times the time takes only a little more paper. */
const gapWidth = (ms: number, many: boolean) => Math.round((many ? 78 : 92) + (many ? 16 : 24) * Math.log2(1 + Math.abs(ms) / DAY / 7));

function useNear(ref: React.RefObject<HTMLElement>, margin: string) {
  const [near, setNear] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    if (near || !el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { root: el.closest("[data-scroller]"), rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [near, ref, margin]);
  return near;
}

export interface StripProps {
  name: string;
  /** Newest first. */
  readings: ReadingMeta[];
  strips?: StripMeta[];
  selecting?: boolean;
  chosen?: string[];
  onToggle?: (id: string) => void;
  onDelete?: (id: string) => void;
  onDate?: (r: ReadingMeta) => void;
}

export function LifeStrip({ name, readings, strips = [], selecting = false, chosen = [], onToggle, onDelete, onDate }: StripProps) {
  const t = useT(), reduced = useReducedMotion(), box = useRef<HTMLDivElement>(null), [small, setSmall] = useState(false), now = useMemo(() => Date.now(), []);
  useDrag(box, reduced);
  useEffect(() => {
    const look = () => setSmall(window.innerWidth < 760);
    look(); window.addEventListener("resize", look);
    return () => window.removeEventListener("resize", look);
  }, []);

  const n = readings.length, many = n > 12, seconds = n === 1 && !small ? 3.6 : 2.05;
  const times = readings.map(dateKey), days = useMemo(() => byDay(strips), [strips]);
  // each stretch of line with the watch days that fall in it; a watch day on a reading's own day comes after it
  const within = (from: number, to: number) => days.filter((d) => { const at = noon(d.day); return at >= from && at < to; });
  const oldest = days.length ? noon(days[days.length - 1].day) : null, before = oldest != null && (!n || oldest < times[n - 1]);

  return (
    <div className="kp-strip" data-many={many || undefined} data-few={n <= 2 || undefined} data-choosing={selecting || undefined}>
      <div ref={box} data-scroller className="kp-scroll" role="region" tabIndex={0} aria-label={t("keep.strip.label", { name })}>
        <ol className="kp-roll">
          <li className="kp-now" data-at={now} style={{ ["--gap" as string]: `${gapWidth(n ? now - times[0] : 30 * DAY, many)}px` }}>
            <div className="kp-paper">
              {n > 0 && <span className="kp-rule" aria-hidden />}
              <Ticks days={within(n ? times[0] : oldest ?? now, Infinity)} from={n ? times[0] : oldest ?? now} to={now} />
              {n > 0 && now - times[0] > DAY / 2 && <p className="kp-gap-word"><span>{small ? gapText(t, now - times[0]) : t("keep.strip.since", { gap: gapText(t, now - times[0]) })}</span></p>}
              <i className="kp-pen" aria-hidden />
            </div>
            <div className="kp-say">
              <p className="kp-today">{t("keep.strip.today")}</p>
              <p className="kp-date">{formatDay(todayIso())}</p>
              {!selecting && <Link href="/read" className="btn-primary">{t("keep.empty.cta")} <ArrowRight size={15} aria-hidden /></Link>}
              <WatchIn days={within(n ? times[0] : oldest ?? now, Infinity)} />
            </div>
          </li>
          {readings.map((r, i) => {
            const older = readings[i + 1], wide = older ? gapWidth(times[i] - times[i + 1], many) : 0;
            const here = older ? within(times[i + 1], times[i]) : [];
            return [
              <OnStrip key={r.id} r={r} at={times[i]} seconds={seconds} first={i === 0} selecting={selecting} picked={chosen.includes(r.id)}
                onToggle={() => onToggle?.(r.id)} onDelete={onDelete && (() => onDelete(r.id))} onDate={onDate && (() => onDate(r))} />,
              older && (
                <li key={`${r.id}-gap`} className="kp-gap" style={{ ["--gap" as string]: `${wide}px` }}>
                  <div className="kp-paper">
                    <span className="kp-rule" aria-hidden />
                    <Ticks days={here} from={times[i + 1]} to={times[i]} />
                    {selecting ? <p className="kp-gap-word"><span>{between(t, r, older)}</span></p> : (
                      <Link className="kp-gap-word" href={`/my-heart/compare?a=${older.id}&b=${r.id}`} draggable={false}
                        aria-label={`${between(t, r, older)}. ${t("keep.strip.compareAria", { a: older.title, b: r.title })}`}>
                        <span>{between(t, r, older)}</span><b>{t("keep.strip.compare")}</b>
                      </Link>
                    )}
                  </div>
                  <div className="kp-say"><WatchIn days={here} /></div>
                </li>
              ),
            ];
          })}
          {before && n > 0 && (
            <li className="kp-gap" data-at={oldest} style={{ ["--gap" as string]: `${gapWidth(times[n - 1] - oldest!, many)}px` }}>
              <div className="kp-paper">
                <Ticks days={within(oldest!, times[n - 1])} from={oldest!} to={times[n - 1]} />
              </div>
              <div className="kp-say"><WatchIn days={within(oldest!, times[n - 1])} /></div>
            </li>
          )}
        </ol>
      </div>
      <StripMap scroller={box} readings={readings} days={days} from={Math.min(n ? times[n - 1] : now, oldest ?? now)} to={now} chosen={chosen} />
    </div>
  );
}

const between = (t: ReturnType<typeof useT>, a: ReadingMeta, b: ReadingMeta) =>
  a.recordedAt && b.recordedAt ? gapText(t, dateKey(a) - dateKey(b)) : t("keep.strip.noDate");

export interface WatchDay { day: string; strips: StripMeta[] }
function byDay(strips: StripMeta[]): WatchDay[] {
  const map = new Map<string, StripMeta[]>();
  for (const s of strips) map.set(s.day, [...(map.get(s.day) ?? []), s]);
  return Array.from(map, ([day, list]) => ({ day, strips: list })).sort((a, b) => b.day.localeCompare(a.day));
}

/** A tick for every day with a watch ECG, at its own place in the stretch. */
function Ticks({ days, from, to }: { days: WatchDay[]; from: number; to: number }) {
  if (!days.length) return null;
  return (
    <span className="kp-ticks" aria-hidden>
      {days.map((d) => <i key={d.day} data-testid="strip-day" style={{ left: `${to > from ? Math.min(100, (100 * (noon(d.day) - from)) / (to - from)) : 50}%` }} />)}
    </span>
  );
}

/** The watch strips of one stretch, opened as a list. */
function WatchIn({ days }: { days: WatchDay[] }) {
  const t = useT(), [open, setOpen] = useState(false), n = days.reduce((s, d) => s + d.strips.length, 0);
  if (!n) return null;
  const a = formatDay(days[days.length - 1].day), b = formatDay(days[0].day);
  return (
    <>
      <button type="button" className="kp-watch" onClick={() => setOpen(true)}><Watch size={15} aria-hidden /> {n === 1 ? t("watch.home.dayOne") : t("watch.home.day", { n })}</button>
      {open && (
        <Dialog title={a === b ? t("keep.strip.watchTitleDay", { a }) : t("keep.strip.watchTitle", { a, b })} onClose={() => setOpen(false)} className="kp-dialog-wide">
          <ol className="kp-watch-days">
            {days.map((d) => (
              <li key={d.day}>
                <h3 className="label-mono">{formatDay(d.day)}</h3>
                <ul>{d.strips.map((s) => <li key={s.id}><StripRow m={s} compact /></li>)}</ul>
              </li>
            ))}
          </ol>
          <Link href={`/my-heart/watch?p=${encodeURIComponent(days[0].strips[0].profileId)}`} className="btn-secondary">{t("watch.home.open")} <ArrowRight size={15} aria-hidden /></Link>
        </Dialog>
      )}
    </>
  );
}

export function OnStrip({ r, at, seconds, first = false, selecting, picked, onToggle, onDelete, onDate }: {
  r: ReadingMeta; at: number; seconds: number; first?: boolean; selecting: boolean; picked: boolean; onToggle: () => void; onDelete?: () => void; onDate?: () => void;
}) {
  const t = useT(), lens = useLens(), when = useWhen(), ownName = useOwnName(), ref = useRef<HTMLLIElement>(null), [on, setOn] = useState(false);
  const d = useDigest(r, seconds, useNear(ref, "0px 900px"));
  // as wide as its own beats; until they are open, as wide as that many beats at its rate would be
  const rr = 60 / (r.summary.hr && r.summary.hr > 20 ? r.summary.hr : 70), roomMm = d?.trace ? d.trace.widthMm : Math.max(1, Math.floor(seconds / rr)) * rr * SPEED;
  // the newest beat is drawn once when the strip is laid down; on a touch screen each one is, as it comes into view
  const ready = !!d?.trace;
  useEffect(() => {
    const el = ref.current;
    if (!ready || !el || typeof IntersectionObserver === "undefined" || typeof matchMedia !== "function") return;
    if (!first && !matchMedia("(hover: none)").matches) return;
    let id = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      id = window.setTimeout(() => setOn(true), first ? 750 : 120);
    }, { threshold: 0.85 });
    io.observe(el);
    return () => { io.disconnect(); clearTimeout(id); };
  }, [ready, first]);
  useEffect(() => { if (!on) return; const id = window.setTimeout(() => setOn(false), seconds * 1000 + 100); return () => clearTimeout(id); }, [on, seconds]);

  const own = ownName(r);
  return (
    <li ref={ref} className="kp-read" data-at={at} data-picked={picked || undefined} data-kind={d?.kind} style={{ ["--room" as string]: roomMm.toFixed(2) }}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") setOn(true); }}>
      <div className="kp-paper">
        <span className="kp-sheet" aria-hidden />
        {d?.trace && <Beat trace={d.trace} on={on} />}
        <span className="kp-rule" aria-hidden />
        {d && !d.trace && <p className="kp-none">{t("keep.strip.noTrace")}</p>}
        {d?.trace && (d.trace.lead !== "II" || d.trace.half) && (
          <p className="kp-lead">{[d.trace.lead !== "II" && t("keep.strip.lead", { lead: d.trace.lead }), d.trace.half && t("keep.strip.half")].filter(Boolean).join(", ")}</p>
        )}
        {selecting && <span className="kp-box" aria-hidden>{picked && <Check size={17} strokeWidth={2.6} />}</span>}
      </div>
      <div className="kp-say">
        <p className="kp-date">{r.recordedAt ? formatDay(r.recordedAt) : when(r)}</p>
        {!r.recordedAt && !selecting && onDate && <button type="button" className="kp-fix" onClick={onDate}><CalendarDays size={14} aria-hidden /> {t("keep.strip.askDate")}</button>}
        <div className="kp-answer" data-wait={!d || undefined}>
          {selecting ? (
            <button type="button" role="checkbox" aria-checked={picked} aria-label={t("keep.timeline.select", { title: r.title })} onClick={onToggle} className="kp-open">{d?.head ?? r.title}</button>
          ) : <Link href={`/my-heart/r/${r.id}`} className="kp-open" draggable={false}>{d?.head ?? r.title}</Link>}
          {d && <p className="kp-kick"><i aria-hidden />{d.kick}</p>}
          {d && d.unsettled.length > 0 && <p className="kp-soft">{d.unsettled.join(", ")}</p>}
          {d && d.also.length > 0 && <p className="kp-soft">{t("keep.strip.more", { n: d.also.length })}</p>}
          {d && d.possible.length > 0 && <p className="kp-soft">{t("keep.strip.possible", { names: d.possible.join(", ") })}</p>}
          {d && lens !== "me" && d.cantTell > 0 && <p className="kp-soft">{t("keep.timeline.cantTell", { n: d.cantTell })}</p>}
        </div>
        <KeyNumbers r={r} />
        {own !== d?.head && <p className="kp-own">{own}</p>}
        {lens === "clinician" && r.summary.model && <p className="kp-own">{t("keep.timeline.model", { name: modelLabel(r.summary.model.name), version: r.summary.model.version })}</p>}
        <SymptomChips note={r.note} />
        {!selecting && onDelete && (
          <button type="button" onClick={onDelete} className="kp-bin" aria-label={t("keep.timeline.delete", { title: r.title })} title={t("keep.timeline.delete", { title: r.title })}><Trash2 size={16} aria-hidden /></button>
        )}
      </div>
    </li>
  );
}
