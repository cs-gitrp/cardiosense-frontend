"use client";
import { ArrowRight } from "lucide-react";
import { findingFor } from "@/lib/cardiosense/findings";
import type { Sample } from "@/lib/cardiosense/types";
import { useT } from "@/lib/i18n/useT";
import { useLang, useLens } from "@/lib/prefs/useLens";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function sampleTitle(s: Pick<Sample, "description">) {
  return cap(s.description);
}

/** First sentence of a finding's plain words, for a demo card. */
function plainLine(code: string, lang: "en" | "hinglish"): string | null {
  const f = findingFor(code);
  if (!f) return null;
  const text = f.me[lang];
  const end = text.search(/[.:](\s|$)/);
  return end > 0 ? text.slice(0, end + 1) : text;
}

/** The demo ECGs: real PTB-XL test recordings, each labelled with what cardiologists reported. */
export function DemoPicker({ samples, onPick, disabled }: {
  samples: Sample[]; onPick: (s: Sample) => void; disabled?: boolean;
}) {
  const t = useT();
  const lens = useLens();
  const lang = useLang();
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {samples.map((s) => {
        const age = s.age != null ? String(s.age).replace(/\.0$/, "") : null;
        const sex = s.sex === "male" ? t("demo.male") : s.sex === "female" ? t("demo.female") : s.sex;
        const line = lens !== "clinician" ? plainLine(s.label, lang) : null;
        return (
          <li key={s.name}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(s)}
              className="group flex h-full w-full items-start gap-3 rounded-[12px] border border-line bg-surface px-4 py-3 text-left transition-[border-color,box-shadow] hover:border-line-strong hover:shadow-1 disabled:opacity-50"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium leading-snug text-ink">
                  {sampleTitle(s)}
                  {lens === "clinician" && <span className="ml-2 font-mono text-[11px] font-normal text-ink-3">{s.label}</span>}
                </span>
                {line && <span className="mt-0.5 block text-[13px] leading-snug text-ink-2">{line}</span>}
                <span className="mt-1 block text-xs text-ink-3">
                  {[age && t("demo.years", { n: age }), sex, s.heart_rate_bpm != null && `${Math.round(s.heart_rate_bpm)} bpm`].filter(Boolean).join(" · ")}
                </span>
              </span>
              <ArrowRight size={16} className="mt-1 shrink-0 text-ink-3 transition group-hover:translate-x-0.5 group-hover:text-heart" aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
