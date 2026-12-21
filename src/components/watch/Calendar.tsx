"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatDay } from "@/components/keep/useKeep";
import { useT } from "@/lib/i18n/useT";
import type { CalendarMonth } from "@/lib/watch/timeline";

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];
const monthName = (m: CalendarMonth) => new Date(Date.UTC(m.year, m.index - 1, 15)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** One month at a time (the months that have entries), each day marked; a tap shows only that day. */
export function Calendar({ months, selected, onSelect }: { months: CalendarMonth[]; selected: string | null; onSelect: (day: string | null) => void }) {
  const t = useT();
  const [i, setI] = useState(0);
  if (!months.length) return null;
  const m = months[Math.min(i, months.length - 1)];
  return (
    <section className="wt-cal" aria-labelledby="wd-cal">
      <div className="wt-cal-head">
        <h2 id="wd-cal" className="title-item">{monthName(m)}</h2>
        <div className="flex gap-1">
          <button type="button" className="wt-turn" aria-label={t("watch.diary.prev")} disabled={i >= months.length - 1} onClick={() => setI(i + 1)}><ChevronLeft size={16} aria-hidden /></button>
          <button type="button" className="wt-turn" aria-label={t("watch.diary.next")} disabled={i === 0} onClick={() => setI(i - 1)}><ChevronRight size={16} aria-hidden /></button>
        </div>
      </div>
      <table >
        <thead>
          <tr>{WEEK.map((d, k) => <th key={k} scope="col">{d}</th>)}</tr>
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
                        data-clinic={c.readings > 0 || undefined}>
                        {c.date}
                        <span aria-hidden>
                          {c.strips > 0 && <i data-look={c.inconclusive > 0 || undefined} />}
                          {c.symptoms && <i data-felt="" />}
                        </span>
                      </button>
                    ) : (
                      <span>{c.date}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="wt-fine">{t("watch.diary.calendarHint")}</p>
    </section>
  );
}
