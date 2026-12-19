"use client";
import "./habits.css";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { HABITS, HABIT_SOURCES, type Habit, type HabitId } from "@/lib/cardiosense/habits";
import { useReducedMotion } from "@/components/see/hooks";
import { useT } from "@/lib/i18n/useT";
import { DayLine, type Stop } from "./DayLine";
import { HabitDrawing } from "./HabitDrawing";

/** Where each habit sits in an ordinary day. The hours only set the order of the page: no guideline asks for them. */
const DAY: { id: HabitId; hour: number; clock: string; short: string }[] = [
  { id: "numbers", hour: 7, clock: "7:00", short: "Numbers" },
  { id: "move", hour: 8.5, clock: "8:30", short: "Move" },
  { id: "food", hour: 13, clock: "1:00", short: "Eat" },
  { id: "stress", hour: 16, clock: "4:00", short: "Breathe" },
  { id: "positive", hour: 18, clock: "6:00", short: "Connect" },
  { id: "tobacco", hour: 19.5, clock: "7:30", short: "No tobacco" },
  { id: "alcohol", hour: 21, clock: "9:00", short: "No alcohol" },
  { id: "sleep", hour: 22.5, clock: "10:30", short: "Sleep" },
];
const STOPS: Stop[] = DAY.map((d) => ({ id: `habit-${d.id}`, hour: d.hour, name: d.short }));

/** The numbers a habit turns on, set large. Every one is a locked slot quoted from the cited page. */
function figures(h: Habit): { n: string; unit: string; what: string }[] {
  const s = h.slots;
  if (h.id === "move") return [{ n: s.min, unit: "minutes", what: "of moderate activity a week, or more (WHO)" }];
  if (h.id === "food") return [{ n: s.veg, unit: "grams", what: "of vegetables and fruit a day, or more" }, { n: s.salt, unit: "grams", what: "of salt a day, and stay under it" }];
  if (h.id === "sleep") return [{ n: s.hours, unit: "hours", what: "a night (American Heart Association)" }, { n: s.hoursIndia, unit: "hours", what: "a day (ICMR-NIN, India)" }];
  if (h.id === "numbers") return [{ n: s.bp, unit: "mmHg", what: "or more, on two different days, counts as high" }];
  return [];
}

/** Everyday heart habits: general, cited guidance for every adult. Never a prescription tied to a finding. */
export function Habits() {
  const t = useT();
  return (
    <article className="hb">
      <header className="hb-head">
        <Link href="/learn" className="hb-back">{t("learn.habits.back")}</Link>
        <h1 className="display-xl">{t("learn.habits.title")}</h1>
        <p className="lede">{t("learn.habits.intro")}</p>
      </header>
      <ol className="hb-day">
        {DAY.map((d) => {
          const h = HABITS.find((x) => x.id === d.id);
          return h ? <HabitHour key={d.id} habit={h} clock={d.clock} half={d.hour < 12 ? "am" : "pm"} /> : null;
        })}
      </ol>
      <p className="hb-hours">The hours are only an ordinary day, to give the page an order. The advice holds at any time.</p>
      <DayLine stops={STOPS} />
    </article>
  );
}

function HabitHour({ habit: h, clock, half }: { habit: Habit; clock: string; half: string }) {
  const t = useT(), reduced = useReducedMotion(), ref = useRef<HTMLLIElement>(null), [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { rootMargin: "0px 0px -28% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const figs = figures(h);
  return (
    <li ref={ref} id={`habit-${h.id}`} className="hb-hour" data-seen={seen || reduced ? "" : undefined}>
      <p className="hb-clock" aria-hidden><b>{clock}</b> {half}</p>
      <div className="hb-say">
        <h2 className="display-l">{t(`learn.habits.${h.id}.title`)}</h2>
        {figs.length > 0 && (
          <dl className="hb-figs">
            {figs.map((f) => <div key={f.what}><dt><b>{f.n}</b> {f.unit}</dt><dd>{f.what}</dd></div>)}
          </dl>
        )}
        <p className="hb-body">{t(`learn.habits.${h.id}.body`, h.slots)}</p>
        <div className="hb-src">
          <p>{t("learn.habits.source")}</p>
          <ul>
            {h.sources.map((id) => {
              const s = HABIT_SOURCES[id];
              return <li key={id}><span>{s.org}: </span><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></li>;
            })}
          </ul>
        </div>
      </div>
      <HabitDrawing id={h.id} on={seen} />
    </li>
  );
}
