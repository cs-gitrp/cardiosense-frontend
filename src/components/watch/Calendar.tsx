"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatDay } from "@/components/keep/useKeep";
import { useT } from "@/lib/i18n/useT";
import type { CalendarMonth } from "@/lib/watch/timeline";
import { cn } from "@/lib/utils";

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];
const monthName = (m: CalendarMonth) => new Date(Date.UTC(m.year, m.index - 1, 15)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** One month at a time (the months that have entries), each day marked; a tap shows only that day. */
export function Calendar({ months, selected, onSelect }: { months: CalendarMonth[]; selected: string | null; onSelect: (day: string | null) => void }) {
  const t = useT();
  const [i, setI] = useState(0);
  if (!months.length) return null;
  const m = months[Math.min(i, months.length - 1)];
  return (
    <section className="panel p-4" aria-labelledby="wd-cal">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id="wd-cal" className="font-display text-base font-semibold text-ink">{monthName(m)}</h2>
        <div className="flex gap-1">
          <button type="button" className="btn-ghost !p-1.5" aria-label={t("watch.diary.prev")} disabled={i >= months.length - 1} onClick={() => setI(i + 1)}><ChevronLeft size={16} aria-hidden /></button>
          <button type="button" className="btn-ghost !p-1.5" aria-label={t("watch.diary.next")} disabled={i === 0} onClick={() => setI(i - 1)}><ChevronRight size={16} aria-hidden /></button>
        </div>
      </div>
      <table className="w-full table-fixed border-separate border-spacing-0.5 text-center">
        <thead>
          <tr>{WEEK.map((d, k) => <th key={k} scope="col" className="label-mono !text-[10px] font-normal">{d}</th>)}</tr>
        </thead>
        <tbody>
          {m.weeks.map((w, r) => (
            <tr key={r}>
              {w.map((c, k) => {
                if (!c) return <td key={k} />;
                const has = c.strips > 0 || c.readings > 0;
                const on = selected === c.day;
                return (
                  <td key={k}>
                    {has ? (
                      <button type="button" aria-pressed={on} data-day={c.day}
                        aria-label={t("watch.diary.dayLabel", { date: formatDay(c.day), n: c.strips, i: c.inconclusive, r: c.readings })}
                        onClick={() => onSelect(on ? null : c.day)}
                        className={cn("relative flex h-9 w-full flex-col items-center justify-center rounded-[8px] text-sm tabular-nums text-ink transition-colors",
                          on ? "bg-heart-soft ring-1 ring-[color:var(--heart-line)]" : "hover:bg-surface-2",
                          c.readings > 0 && "outline outline-1 -outline-offset-2 outline-[color:var(--ink-3)]")}>
                        <span className="leading-none">{c.date}</span>
                        <span className="mt-1 flex gap-0.5" aria-hidden>
                          {c.strips > 0 && <span className={cn("h-1.5 w-1.5 rounded-full", c.inconclusive ? "bg-unsure-mark" : "bg-ok")} />}
                          {c.symptoms && <span className="h-1.5 w-1.5 rounded-full bg-ink-2" />}
                        </span>
                      </button>
                    ) : (
                      <span className="flex h-9 items-center justify-center text-sm tabular-nums text-ink-3">{c.date}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-ink-3">{t("watch.diary.calendarHint")}</p>
    </section>
  );
}
