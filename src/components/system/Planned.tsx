import Link from "next/link";
import { Compass } from "lucide-react";

export interface PlannedProps {
  title: string;
  what: string;
  today: { href: string; label: string; detail: string }[];
}

/** For something not built yet: says so plainly, and what works today. Never a dead end. */
export function PlannedScreen({ title, what, today }: PlannedProps) {
  return (
    <div className="mx-auto max-w-2xl py-10">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border-dark bg-surface-2 px-3 py-1 text-xs font-medium text-text-muted">
        <Compass size={13} aria-hidden /> Planned
      </span>
      <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight text-text">{title}</h1>
      <p className="mt-3 text-text-muted">{what}</p>
      <h2 className="mt-8 text-sm font-semibold uppercase tracking-wider text-text-subtle">What works today</h2>
      <ul className="mt-3 space-y-3">
        {today.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className="group block rounded-2xl border border-border bg-surface px-5 py-4 transition hover:border-border-dark hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
              <span className="font-medium text-text group-hover:text-accent">{t.label}</span>
              <span className="mt-0.5 block text-sm text-text-muted">{t.detail}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export const TODAY = {
  read: { href: "/read", label: "Read an ECG", detail: "Upload a recording, or open one of the demo ECGs, and see what the models read and where they can't tell." },
  lab: { href: "/lab/clinical", label: "Clinical Risk Lab", detail: "A transparent points score from age, sex, chest pain and exercise-test results." },
  evidence: { href: "/evidence", label: "Evidence", detail: "How each served model scored on held-out test ECGs, statement by statement." },
} as const;
