"use client";
import { useEffect, useRef, useState } from "react";
import { findingFor } from "@/lib/cardiosense/findings";
import type { Sample } from "@/lib/cardiosense/types";
import { useT } from "@/lib/i18n/useT";
import { useLang, useLens } from "@/lib/prefs/useLens";
import { LeadRun } from "./LeadRun";
import { loadStrips, type Strip } from "./PaperTrace";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function sampleTitle(s: Pick<Sample, "description">) {
  return cap(s.description);
}

/** First sentence of a finding's plain words, for a demo. */
function plainLine(code: string, lang: "en" | "hinglish"): string | null {
  const f = findingFor(code);
  if (!f) return null;
  const text = f.me[lang];
  const end = text.search(/[.:](\s|$)/);
  return end > 0 ? text.slice(0, end + 1) : text;
}

/** The demo ECGs, shown as what they are: each row is that recording's own heartbeat. */
export function DemoPicker({ samples, onPick, disabled }: { samples: Sample[]; onPick: (s: Sample) => void; disabled?: boolean }) {
  const t = useT(), lens = useLens(), lang = useLang();
  const [strips, setStrips] = useState<Record<string, Strip>>({});
  const [on, setOn] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { let live = true; loadStrips().then((s) => { if (live) setStrips(s); }).catch(() => { /* rows read without it */ }); return () => { live = false; }; }, []);
  // no pointer to hover with: the row in the middle of the screen runs
  useEffect(() => {
    if (!list.current || typeof IntersectionObserver === "undefined" || window.matchMedia?.("(hover: hover)").matches) return;
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setOn((e.target as HTMLElement).dataset.name ?? null); }, { rootMargin: "-46% 0px -46% 0px" });
    list.current.querySelectorAll("li").forEach((li) => io.observe(li));
    return () => io.disconnect();
  }, [samples]);
  return (
    <ul className="strips" ref={list} onPointerLeave={(e) => { if (e.pointerType === "mouse") setOn(null); }}>
      {samples.map((s) => {
        const age = s.age != null ? String(s.age).replace(/\.0$/, "") : null;
        const sex = s.sex === "male" ? t("demo.male") : s.sex === "female" ? t("demo.female") : s.sex;
        const line = lens !== "clinician" ? plainLine(s.label, lang) : null, strip = strips[s.name];
        return (
          <li key={s.name} data-name={s.name} data-on={on === s.name ? "" : undefined}>
            <button type="button" disabled={disabled} onClick={() => onPick(s)} onPointerEnter={(e) => { if (e.pointerType === "mouse") setOn(s.name); }} onFocus={() => setOn(s.name)} onBlur={() => setOn(null)}>
              <span className="strip-name">
                <b>{sampleTitle(s)}</b>
                {lens === "clinician" && <i className="font-mono">{s.label}</i>}
                {line && <span>{line}</span>}
              </span>
              <span className="strip-run"><LeadRun strip={strip} on={on === s.name} />{strip && <i className="font-mono" aria-hidden>{strip.lead}</i>}</span>
              <span className="strip-who">{[age && t("demo.years", { n: age }), sex, s.heart_rate_bpm != null && `${Math.round(s.heart_rate_bpm)} bpm`].filter(Boolean).map((x) => <span key={String(x)}>{x}</span>)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
