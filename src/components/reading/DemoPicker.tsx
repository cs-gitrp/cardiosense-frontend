"use client";
import { ArrowRight } from "lucide-react";
import type { Sample } from "@/lib/cardiosense/types";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function sampleTitle(s: Pick<Sample, "description">) {
  return cap(s.description);
}

/** The demo ECGs: real PTB-XL test recordings, each labelled with what cardiologists reported. */
export function DemoPicker({ samples, onPick, disabled }: {
  samples: Sample[]; onPick: (s: Sample) => void; disabled?: boolean;
}) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {samples.map((s) => {
        const age = s.age != null ? String(s.age).replace(/\.0$/, "") : null;
        return (
          <li key={s.name}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(s)}
              className="group flex w-full items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-left transition hover:border-border-dark hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-text">{sampleTitle(s)}</span>
                <span className="block text-xs text-text-muted">
                  {[age && `${age} y`, s.sex, s.heart_rate_bpm != null && `${Math.round(s.heart_rate_bpm)} bpm`].filter(Boolean).join(" · ")}
                </span>
              </span>
              <ArrowRight size={16} className="shrink-0 text-text-subtle transition group-hover:translate-x-0.5 group-hover:text-accent" aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
