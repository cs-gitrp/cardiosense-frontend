/**
 * The reason for a watch's label, in the reader's language. The API gives each rule's finding in English with its
 * numbers; the screens say the same thing from words in i18n, filling the numbers from the strip's own measurements
 * (and the rule's threshold from the API's text). A rule this page doesn't know falls back to the API's English.
 */
import type { WatchRule, WatchStrip } from "./types";

export type ReasonKey =
  | "no_beats" | "short" | "noise" | "rate_low" | "rate_high" | "rate_above_sinus_range" | "extra_beats"
  | "few_extra_beats" | "few_extra_beats_one" | "irregular" | "low_signal" | "rate_label_high" | "rate_label_low";

export interface ReasonWords { key: ReasonKey; slots: Record<string, string | number> }

/** "10–15 s, 15–20 s": the parts with a real problem (baseline wander alone only warns). */
export function noisyParts(s: WatchStrip): string {
  return (s.noise?.segments ?? []).filter((g) => g.issues.some((i) => i !== "baseline wander"))
    .map((g) => `${+g.start_s.toFixed(1)}–${+g.end_s.toFixed(1)} s`).join(", ");
}

const num = (re: RegExp, text: string): number | null => {
  const m = re.exec(text);
  return m ? Number(m[1]) : null;
};

export function reasonWords(s: WatchStrip, rule: WatchRule): ReasonWords | null {
  const bpm = s.rate?.average_bpm != null && Number.isFinite(s.rate.average_bpm) ? Math.round(s.rate.average_bpm) : null;
  const n = s.beats?.early_beats ?? 0;
  switch (rule.id) {
    case "no_beats": return { key: "no_beats", slots: {} };
    case "short": return { key: "short", slots: { s: Math.round(s.seconds) } };
    case "noise": {
      const parts = noisyParts(s);
      return parts ? { key: "noise", slots: { parts } } : null;
    }
    case "rate_low": case "rate_high": case "rate_above_sinus_range":
      return bpm == null ? null : { key: rule.id, slots: { bpm } };
    case "extra_beats": {
      const k = num(/(\d+) or more/, rule.finding);
      return k == null ? null : { key: "extra_beats", slots: { n, s: Math.round(s.seconds), k } };
    }
    case "few_extra_beats": {
      const k = num(/fewer than the (\d+)/, rule.finding);
      if (k == null) return null;
      return n === 1 ? { key: "few_extra_beats_one", slots: { k } } : { key: "few_extra_beats", slots: { n, k } };
    }
    case "irregular": return { key: "irregular", slots: {} };
    case "low_signal": {
      const mv = s.beats?.median_beat_mv;
      return mv == null ? null : { key: "low_signal", slots: { mv: mv.toFixed(2) } };
    }
    case "rate_label_disagrees":
      if (bpm == null) return null;
      return { key: /reported a high/.test(rule.finding) ? "rate_label_high" : "rate_label_low", slots: { bpm } };
    default: return null;
  }
}

/** The rule's source: a link when it is a web address, plain words otherwise (a research note, for example). */
export function sourceLink(source: string | null | undefined): string | null {
  return source && /^https:\/\//.test(source) ? source : null;
}
