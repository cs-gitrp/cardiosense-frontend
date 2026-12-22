/** The atlas's real traces: which lead and record stands for each finding, how much room it gets, and the signals
 *  themselves (both written by scripts/make-atlas-beats.mjs from the PTB-XL examples; nothing is drawn by hand). */
import { FINDINGS, type Finding } from "@/lib/cardiosense/findings";
import { GROUPS, type Group } from "@/lib/cardiosense/findings/library";
import type { Strip } from "@/components/reading/PaperTrace";
import meta from "./atlas-beats.json";

/** one: a beat or two. half, two: rhythms and wide shapes. full: the strip that opens a chapter. */
export type Room = "one" | "half" | "two" | "full";
export interface Specimen { lead: string; id: number; room: Room; /** mV above and below the resting line */ up: number; dn: number }
/** `r`: the sample of one full beat's main spike. */
export type Beat = Strip & { r: number };

const SPEC = meta as Record<string, Specimen>;
const PLACE = new Map(Object.keys(SPEC).map((code, i) => [code, i]));
export const specimenFor = (code: string): Specimen | undefined => SPEC[code];

/** The chapters in reading order, each finding in its place (anything without a trace goes last in its chapter). */
export const CHAPTERS: { group: Group; items: Finding[] }[] = (Object.keys(GROUPS) as Group[]).map((group) => ({
  group,
  items: FINDINGS.filter((f) => f.group === group).sort((a, b) => (PLACE.get(a.code) ?? 999) - (PLACE.get(b.code) ?? 999)),
}));
export const IN_ORDER: Finding[] = CHAPTERS.flatMap((c) => c.items);

/** Where a strip too long for its place (a phone) rests, in seconds: the moment that shows the finding. Taken from where
 *  the beats fall in these very recordings; a strip that fits shows all of itself and ignores this. */
export const REST_AT: Record<string, number> = { PVC: 1, TRIGU: 1.2, SVARR: 1.5, "2AVB": 1.9, "3AVB": 1.25 };

let beats: Promise<Record<string, Beat>> | null = null;
export function loadBeats(): Promise<Record<string, Beat>> {
  beats ??= fetch("/home/atlas-beats.json")
    .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then((d: { fs: number; strips: Record<string, { r: number; y: number[] }> }) =>
      Object.fromEntries(Object.entries(d.strips).map(([code, s]) => [code, { lead: SPEC[code]?.lead ?? "", fs: d.fs, r: s.r, uv: s.y.map((v) => v * 10) }])))
    .catch((e) => { beats = null; throw e; });
  return beats;
}

/** Findings one beat can't show: they live in the spacing between beats, or in a beat that differs from its neighbours,
 *  and a typical (median) beat would average exactly that away. They are shown as two strips with the gaps marked. */
export const AS_STRIP: Record<string, string> = {
  SR: "the point is that every gap is alike",
  SBRAD: "the point is how long the gaps are",
  STACH: "the point is how short the gaps are",
  SARRH: "the gaps stretch and shrink with the breath",
  AFIB: "no two gaps are alike, and the P wave is missing in all of them",
  AFLT: "flutter waves run on between and through the beats",
  PSVT: "a fast run; its P waves hide in the neighbouring beat",
  SVTAC: "a fast run; its P waves hide in the neighbouring beat",
  SVARR: "uneven gaps",
  PAC: "one early beat among usual ones",
  PVC: "one early, wide beat among usual ones",
  "PRC(S)": "early beats among usual ones",
  BIGU: "usual and early beats take turns",
  TRIGU: "every third beat is early",
  "2AVB": "some beats are missing after their P wave",
  "3AVB": "P waves and beats keep separate time",
};
