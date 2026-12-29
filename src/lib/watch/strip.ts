/**
 * One watch strip's facts, worked out once when it is saved: what the diary lists, how it is grouped and filtered,
 * and the calm status it shows. Pure functions.
 */
import type { Call } from "../cardiosense/types";
import { whyOf } from "./reason";
import type { SymptomNote } from "../keep/types";
import {
  NEEDS_EXPLAINING,
  type BeatTest,
  type LabelKind,
  type StripMeta,
  type WatchModelCard,
  type WatchStrip,
} from "./types";

const fin = (v: number | null | undefined): number | null => (v == null || !Number.isFinite(v) ? null : v);
const isoDay = /^(\d{4}-\d{2}-\d{2})/;

/** The day on the watch's own clock ("2026-12-05T21:10:00+05:30" → "2026-12-05"), else the local day of `fallback`. */
export function stripDay(recorded: string | null, fallback: string): string {
  const m = recorded ? isoDay.exec(recorded) : null;
  if (m && !Number.isNaN(Date.parse(recorded!))) return m[1];
  const d = new Date(fallback);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** "21:10" on the watch's own clock, or "" when the file gave no time. */
export function stripTime(recorded: string | null): string {
  const m = recorded ? /T(\d{2}:\d{2})/.exec(recorded) : null;
  return m ? m[1] : "";
}

/** Milliseconds since 1970 for ordering and the calm rule; strips without a time sort by when they were saved. */
export function stripMoment(s: Pick<StripMeta, "recorded" | "savedAt">): number {
  const t = s.recorded ? Date.parse(s.recorded) : NaN;
  return Number.isNaN(t) ? Date.parse(s.savedAt) : t;
}

export const needsReason = (k: LabelKind) => NEEDS_EXPLAINING.includes(k);

/** What this reading called atrial fibrillation on the strip; null when it could not read it or gave no call. */
export function afibCall(s: Pick<WatchStrip, "rhythm">): Call | null {
  if (s.rhythm?.status !== "ok" && s.rhythm?.status !== "caution") return null;
  return s.rhythm.statements?.find((x) => x.code === "AFIB")?.call ?? null;
}

export function summarizeStrip(s: WatchStrip, ids: { id: string; profileId: string; savedAt: string; note?: SymptomNote | null; beatTest: BeatTest | null }): StripMeta {
  const avg = fin(s.rate?.average_bpm);
  const st = s.rhythm?.statements ?? [];
  const why = whyOf(s).main;
  const read = s.rhythm?.status === "ok" || s.rhythm?.status === "caution";
  return {
    id: ids.id,
    profileId: ids.profileId,
    kind: "watch",
    file: s.file,
    vendor: s.vendor,
    source: s.source,
    recorded: s.recorded ?? null,
    savedAt: ids.savedAt,
    day: stripDay(s.recorded ?? null, ids.savedAt),
    label: s.watch?.label ?? null,
    labelKind: s.watch?.kind ?? "unknown",
    seconds: s.seconds,
    counts: { N: s.beats.counts.N ?? 0, S: s.beats.counts.S ?? 0, V: s.beats.counts.V ?? 0 },
    early: s.beats.early_beats ?? 0,
    typed: !!s.beats.classifier,
    rate: avg == null ? null : { avg, min: fin(s.rate.min_bpm), max: fin(s.rate.max_bpm) },
    irregular: s.irregularity?.verdict ?? null,
    noise: s.noise?.verdict ?? "unknown",
    noisySeconds: s.noise?.noisy_seconds ?? 0,
    reason: {
      applies: !!s.explanation?.applies,
      rule: why?.id ?? s.explanation?.rule ?? null,
      strength: why?.strength ?? null,
    },
    rhythm: {
      status: s.rhythm?.status ?? "unavailable",
      likely: read ? st.filter((x) => x.call === "likely").sort((a, b) => b.probability - a.probability)
        .map((x) => ({ code: x.code, name: x.name, probability: x.probability })) : [],
      afib: afibCall(s),
    },
    note: ids.note ?? null,
    bytes: JSON.stringify(s).length,
    beatTest: ids.beatTest,
  };
}

/** The beat classifier's standard numbers from the model card (MIT-BIH DS2, AAMI), or null if the card lacks them. */
export function beatTestOf(card: WatchModelCard | null | undefined): BeatTest | null {
  const t = card?.beats?.test?.mitbih_ds2_mlii;
  const S = t?.classes?.S, V = t?.classes?.V;
  if (!S || !V || ![S.se, S.ppv, V.se, V.ppv].every((x) => typeof x === "number" && Number.isFinite(x))) return null;
  return { test: "MIT-BIH DS2", model: `${card!.beats.name} ${card!.beats.version}`, pvcSe: V.se, pvcPpv: V.ppv, pacSe: S.se, pacPpv: S.ppv };
}

/** "about 1 in 5" from a sensitivity of 0.189. */
export const oneIn = (se: number) => Math.max(1, Math.round(1 / Math.max(se, 1e-6)));

/**
 * The calm status a strip shows. Never an alarm colour: "classified" is the watch's own normal result, "reason"
 * means it could not classify and we found why, "noReason" that we could not tell, "af" that the watch itself
 * flagged AFib (something to show a doctor, said plainly, not in red).
 */
export type StripStatus = "classified" | "reason" | "noReason" | "af" | "other";
export function stripStatus(m: Pick<StripMeta, "labelKind" | "reason">): StripStatus {
  if (m.labelKind === "sinus") return "classified";
  if (m.labelKind === "af") return "af";
  if (needsReason(m.labelKind)) return m.reason.rule ? "reason" : "noReason";
  return "other";
}

export const hasSymptoms = (m: Pick<StripMeta, "note">) => !!m.note && (m.note.tags.length > 0 || !!m.note.text);
