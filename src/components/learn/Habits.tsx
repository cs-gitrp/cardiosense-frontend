"use client";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { HABITS, HABIT_SOURCES } from "@/lib/cardiosense/habits";
import { useT } from "@/lib/i18n/useT";

/** Everyday heart habits: general, cited guidance for every adult. Never a prescription tied to a finding. */
export function Habits() {
  const t = useT();
  return (
    <article className="space-y-8">
      <Link href="/learn" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-3 hover:text-heart">
        <ArrowLeft size={15} aria-hidden /> {t("learn.habits.back")}
      </Link>
      <header className="max-w-3xl">
        <h1 className="display-l text-ink">{t("learn.habits.title")}</h1>
        <p className="mt-3 text-ink-2">{t("learn.habits.intro")}</p>
      </header>
      <ul className="grid gap-4 md:grid-cols-2">
        {HABITS.map((h) => (
          <li key={h.id} className="panel flex flex-col px-5 py-4">
            <h2 className="font-display text-base font-semibold text-ink">{t(`learn.habits.${h.id}.title`)}</h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">{t(`learn.habits.${h.id}.body`, h.slots)}</p>
            <p className="label-mono mt-3">{t("learn.habits.source")}</p>
            <ul className="mt-1 space-y-1 text-[13px]">
              {h.sources.map((id) => {
                const s = HABIT_SOURCES[id];
                return (
                  <li key={id}>
                    <span className="text-ink-3">{s.org}: </span>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-ink-2 underline decoration-line-strong underline-offset-2 hover:text-heart">
                      {s.title}
                    </a>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </article>
  );
}
