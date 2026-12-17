/** Test helper: a synthetic 12-lead display signal (Gaussian P, QRS and T per beat), so tests know the truth. */
import type { Display } from "@/lib/cardiosense/types";

export const SYN_LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];

/** Per-lead amplitude (mV) of P, R and T. */
const AMP: Record<string, [number, number, number]> = {
  I: [0.1, 0.8, 0.25], II: [0.15, 1.2, 0.35], III: [0.05, 0.4, 0.1], aVR: [-0.12, -1.0, -0.3], aVL: [0.02, 0.2, 0.08],
  aVF: [0.1, 0.8, 0.22], V1: [0.08, -0.6, -0.1], V2: [0.1, -0.2, 0.4], V3: [0.1, 0.5, 0.45], V4: [0.1, 1.2, 0.4],
  V5: [0.1, 1.3, 0.35], V6: [0.1, 1.0, 0.3],
};

export interface SynOpts {
  fs?: number;
  seconds?: number;
  beats: number[]; // R times, s
  pr?: number; // s, R minus P peak
  wide?: number[]; // indices of beats drawn wide (different shape, no P)
  noise?: number;
  dropLeads?: string[];
}

export function synthetic(o: SynOpts): Display {
  const fs = o.fs ?? 500;
  const n = Math.round((o.seconds ?? 10) * fs);
  const pr = o.pr ?? 0.16;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  const g = (t: number, c: number, w: number) => Math.exp(-((t - c) ** 2) / (2 * w * w));
  const signal: (number | null)[][] = [];
  for (let i = 0; i < n; i++) {
    const t = i / fs;
    const row = SYN_LEADS.map((l) => {
      if (o.dropLeads?.includes(l)) return null;
      const [p, r, tw] = AMP[l];
      let v = 0;
      o.beats.forEach((b, k) => {
        if (Math.abs(t - b) > 0.8) return;
        if (o.wide?.includes(k)) {
          v += -r * 1.2 * g(t, b, 0.03) + -tw * 1.5 * g(t, b + 0.3, 0.06);
        } else {
          v += p * g(t, b - pr, 0.025) + r * g(t, b, 0.012) + tw * g(t, b + 0.3, 0.045);
        }
      });
      return v + (o.noise ?? 0) * rnd();
    });
    signal.push(row);
  }
  return { fs, units: "mV", leads: SYN_LEADS, signal };
}

export const evenly = (start: number, rr: number, until: number) => {
  const out: number[] = [];
  for (let t = start; t < until; t += rr) out.push(+t.toFixed(4));
  return out;
};
