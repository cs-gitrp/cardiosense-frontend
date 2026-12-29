/**
 * The reason for a watch's label, in the reader's language. The API gives each rule's finding in English with its
 * numbers; the screens say the same thing from words in i18n, filling the numbers from the strip's own measurements.
 * A rule this page doesn't know falls back to the API's English.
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
    case "extra_beats": return n < 1 ? null : { key: "extra_beats", slots: { n, s: Math.round(s.seconds) } };
    case "few_extra_beats":
      return n < 1 ? null : n === 1 ? { key: "few_extra_beats_one", slots: { s: Math.round(s.seconds) } } : { key: "few_extra_beats", slots: { n, s: Math.round(s.seconds) } };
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

const APPLE = "https://support.apple.com/en-us/120278";
const EXTRA = new Set(["extra_beats", "few_extra_beats"]);
/** Whether a rule is about extra beats: Apple names other rhythms as a cause, never extra beats themselves. */
export const aboutExtraBeats = (r: Pick<WatchRule, "id">) => EXTRA.has(r.id);

/** No watch maker says extra beats cause "Inconclusive", so they may explain a label and never more than that. Strips
 *  saved before 30 December 2026 carry the firmer claim, and are read here the way a new one is. */
function settled(r: WatchRule, s: WatchStrip): WatchRule {
  if (!aboutExtraBeats(r)) return r;
  const old = !sourceLink(r.source);
  const finding = !old ? r.finding : r.id === "extra_beats"
    ? r.finding.replace(/ Extra beats make the rhythm irregular;[\s\S]*$/, " Extra beats make the rhythm irregular, and Apple says a recording can be Inconclusive when it shows signs of a rhythm the app is not designed to recognise.")
    : r.finding.replace(/; fewer than[\s\S]*$/, ` in ${Math.round(s.seconds)} s. So few may or may not explain it.`);
  return { ...r, strength: "may explain", finding, ...(old && { source: APPLE, source_kind: "published by Apple about its own watch: other rhythms can give Inconclusive; it does not name extra beats" }) };
}

/** Why the watch gave this label: the firmest rule first, then whatever else was seen. */
export function whyOf(s: WatchStrip): { main: WatchRule | null; rest: WatchRule[]; all: WatchRule[] } {
  const all = (s.explanation?.rules_fired ?? []).map((r) => settled(r, s));
  const main = all.find((r) => r.strength === "explains") ?? all.find((r) => r.id === s.explanation?.rule) ?? null;
  return { main, rest: all.filter((r) => r !== main), all };
}

/** The irregularity method and where its cut-off comes from, without the project's own notes on it. */
export const methodWords = (method: string) => method.replace(/,? not validated by us[^.;]*/i, "");

/** The rule's source: a link when it is a web address, plain words otherwise (a research note, for example). */
export function sourceLink(source: string | null | undefined): string | null {
  return source && /^https:\/\//.test(source) ? source : null;
}
