/** Our wave edges for the calipers: the typical beat's measured timings (lib/see) placed on every ordinary beat (not
 *  early, same shape), plus the intervals the reading stands by. Edges on early or different beats are left out: the
 *  typical beat says nothing about their shape. */
import type { Analysis } from "./types";
import { buildSee } from "@/lib/see";
import type { CaliperReference, Edge } from "@/components/ecg/calipers";

export function caliperReference(a: Analysis): CaliperReference | null {
  if (a.diagnosis?.status === "refused" || !a.measurements?.ok) return null;
  const see = buildSee(a);
  if (!see.ok) return null;
  const t = see.timings, m = a.measurements, doubt = new Set(m.check ?? []);
  const edges: Edge[] = [];
  see.rhythm.beats.forEach((b, beat) => {
    if (b.early || b.shape === "different") return;
    // an edge whose measurement the reading doubts is not offered either
    if (t.pOn != null && t.source.pr === "measured" && !doubt.has("pr_ms")) edges.push({ t: b.t + t.pOn / 1000, kind: "p_on", beat });
    if (!doubt.has("qrs_ms")) edges.push({ t: b.t + t.qrsOn / 1000, kind: "qrs_on", beat }, { t: b.t + t.qrsOff / 1000, kind: "qrs_off", beat });
    if (t.source.qt === "measured" && !doubt.has("qt_ms")) edges.push({ t: b.t + t.tOff / 1000, kind: "t_end", beat });
  });
  const keep = (field: string, v: number | null | undefined) => (v != null && Number.isFinite(v) && !doubt.has(field) ? v : undefined);
  const ours = { pr: keep("pr_ms", m.pr_ms), qrs: keep("qrs_ms", m.qrs_ms), qt: keep("qt_ms", m.qt_ms), rr: keep("rr_ms", m.rr_ms) };
  return { edges, ours: Object.fromEntries(Object.entries(ours).filter(([, v]) => v != null)), rrMs: ours.rr ?? null };
}
