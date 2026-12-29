"use client";
/** What the strip draws for one saved reading: a second or two of its own lead II at true proportions, and its answer in
 *  a few words. A whole analysis is half a megabyte, so it is opened once, boiled down to this, and let go. */
import { useEffect, useState } from "react";
import { answerOf, type Answer } from "@/lib/cardiosense/answer";
import type { Analysis } from "@/lib/cardiosense/types";
import { getKeepStore } from "@/lib/keep/client";
import { unitScale } from "@/lib/keep/paper";
import type { ReadingMeta } from "@/lib/keep/types";
import { detectBeats, leadsFromDisplay, lostBeats, median, rhythmOf, type Lead, type LeadSet } from "@/lib/see";

/** Paper speed and height: 25 mm a second, 10 mm a millivolt. */
export const SPEED = 25;
export const GAIN = 10;
const LEADS: Lead[] = ["II", "I", "V5", "V2", "III", "aVF", "V1", "V6", "aVL", "aVR", "V3", "V4"];

export interface Trace {
  lead: string;
  /** Millimetres: x from the start of the cut, y from the resting line, down is positive. */
  points: [number, number][];
  d: string;
  widthMm: number;
  /** Where the line ends, above or below the resting line. */
  endMm: number;
  /** Drawn at 5 mm a millivolt because it would not fit the paper at 10, as an ECG machine does. */
  half: boolean;
}
export interface Digest {
  kind: Answer["kind"];
  kick: string;
  head: string;
  also: string[];
  possible: string[];
  /** Serious findings it could not settle, by name. */
  unsettled: string[];
  cantTell: number;
  trace: Trace | null;
}

const path = (p: [number, number][]) => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join("");

/** Where to cut: whole beats, from just before one P wave to just before another, so both ends sit on the resting line. */
function window(set: LeadSet, seconds: number): [number, number] {
  const beats = rhythmOf(set, detectBeats(set)).beats, pre = (rr: number) => Math.min(0.36, 0.42 * rr);
  for (let i = 1; i < beats.length - 1; i++) {
    const rr = beats[i + 1].t - beats[i].t, from = beats[i].t - pre(rr);
    if (from < 0) continue;
    let to = 0;
    for (let k = i + 1; k < beats.length; k++) { const end = beats[k].t - pre(beats[k].t - beats[k - 1].t); if (end - from <= seconds) to = end; }
    if (to) return [from, to];
    break;
  }
  return [0, Math.min(seconds, set.seconds)];
}

/** The lead to draw and its values in millivolts. Where no whole lead was recorded (a photo gives each one only its
 *  part of the page) or it is too short to find beats in, the longest stretch there is, as it is. */
function signalOf(d: Analysis["display"], seconds: number): { lead: string; y: Float64Array; fs: number; n: number; cut: [number, number] } | null {
  const got = leadsFromDisplay(d);
  if (got.ok) {
    const { set } = got, lead = LEADS.find((l) => set.leads[l]);
    if (lead) return { lead, y: set.leads[lead]!, fs: set.fs, n: set.n, cut: window(set, seconds) };
  }
  if (!d?.signal?.length || !(d.fs > 0)) return null;
  const k = unitScale(d.units);
  let best: { lead: string; from: number; to: number } | null = null;
  d.leads.forEach((lead, c) => {
    for (let i = 0, from = 0; i <= d.signal.length; i++) {
      const v = d.signal[i]?.[c];
      if (typeof v === "number" && Number.isFinite(v)) continue;
      if (!best || i - from > best.to - best.from || (lead === "II" && i - from === best.to - best.from)) best = { lead, from, to: i };
      from = i + 1;
    }
  });
  if (!best) return null;
  const { lead, from, to } = best as { lead: string; from: number; to: number }, col = d.leads.indexOf(lead), y = Float64Array.from(d.signal.slice(from, to), (r) => (r[col] as number) * k);
  const flat = y.every((v) => Math.abs(v - y[0]) < 0.01);
  return y.length / d.fs < 0.5 || flat ? null : { lead, y, fs: d.fs, n: y.length, cut: [0, Math.min(seconds, y.length / d.fs)] };
}

export function cutTrace(a: Pick<Analysis, "display">, seconds: number): Trace | null {
  const set = signalOf(a.display, seconds);
  if (!set) return null;
  const { lead, y, cut: [from, to] } = set, i0 = Math.round(from * set.fs), i1 = Math.min(set.n - 1, Math.round(to * set.fs));
  const edge = Math.max(2, Math.round(0.03 * set.fs)), rest = median(y.subarray(i0, i0 + edge));
  let up = 0, dn = 0;
  for (let i = i0; i <= i1; i++) { up = Math.max(up, y[i] - rest); dn = Math.max(dn, rest - y[i]); }
  const half = up > 2.3 || dn > 1.5, gain = half ? GAIN / 2 : GAIN, step = Math.max(1, Math.round(set.fs / 250));
  const points: [number, number][] = [];
  for (let i = i0; i <= i1; i += step) points.push([((i - i0) / set.fs) * SPEED, -(y[i] - rest) * gain]);
  const last = points[points.length - 1];
  return { lead, points, d: path(points), widthMm: last[0], endMm: last[1], half };
}

export function digest(a: Analysis, seconds: number): Digest {
  const ans = answerOf(a.diagnosis, a.safety, lostBeats(a));
  return {
    kind: ans.kind, kick: ans.kick, head: ans.head, also: ans.also.map((s) => s.name), possible: ans.possible.map((s) => s.name), unsettled: ans.unsettled.map((f) => f.name),
    cantTell: ans.counts.cantTell, trace: cutTrace(a, seconds),
  };
}

/** For a reading whose full analysis can't be opened: what was noted when it was saved, and no trace. */
function fromSummary({ summary: s }: ReadingMeta): Digest {
  const ans = answerOf({ status: s.status, statements: [] }), [first, ...also] = s.likely;
  // a serious finding it could not settle never goes back to "Normal ECG" because the rest can't be opened
  if (s.unsettled?.length) return { kind: "unsettled", kick: "Can't tell, and it matters", head: "Something here needs a doctor's eye.", also: [], possible: [], unsettled: s.unsettled, cantTell: s.cantTell, trace: null };
  return { kind: first ? "likely" : ans.kind, kick: first ? "Likely" : ans.kick, head: first?.name ?? ans.head, also: also.map((l) => l.name), possible: [], unsettled: [], cantTell: s.cantTell, trace: null };
}

const done = new Map<string, Digest>();
let line: Promise<unknown> = Promise.resolve();

/** The digest of one saved reading, opened one at a time and only when `wanted`. Null until it is there. */
export function useDigest(r: ReadingMeta, seconds: number, wanted: boolean): Digest | null {
  const key = `${r.id}|${r.bytes}|${seconds}`, [, seen] = useState("");
  const got = done.get(key) ?? null;
  useEffect(() => {
    if (!wanted || done.has(key)) return;
    let alive = true;
    line = line.then(async () => {
      if (!alive) return;
      if (!done.has(key)) {
        const saved = await (await getKeepStore()).reading(r.id);
        done.set(key, saved ? digest(saved.analysis, seconds) : fromSummary(r));
      }
    }).catch(() => { done.set(key, fromSummary(r)); }).then(() => { if (alive) seen(key); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, wanted]);   // the key names the reading, its size and the cut
  return got;
}
