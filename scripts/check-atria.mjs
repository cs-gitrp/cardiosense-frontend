// Checks src/lib/see/atria.ts and the beat finder against waves marked by cardiologists.
//   LUDB  200 ten-second 12-lead ECGs (Kalyakulina et al., PhysioNet, Open Data Commons Attribution 1.0): built on these
//   ISP   475 ten-second 12-lead ECGs (Avetisyan et al., Zenodo 14679837, CC BY-ND 4.0): its "train" part helped set
//         three rules, its "test" part was read once, at the end
//   node scripts/check-atria.mjs <LUDB folder> <isp_delineation_dataset folder> [--talk] [--write]
import { readFileSync, writeFileSync } from "node:fs";
import "./app-ts.mjs";
const { leadsFromDisplay, detectBeats, rhythmOf, medianBeat, beatTimings } = await import("../src/lib/see/signal.ts");
const { findAtria } = await import("../src/lib/see/atria.ts");
const [ludb, isp] = process.argv.slice(2).filter((x) => !x.startsWith("--")), talk = process.argv.includes("--talk");

/** WFDB: format 16, or 80 (one byte a sample, 128 is zero), with its header. */
function record(path) {
  const h = readFileSync(`${path}.hea`, "utf8").split(/\r?\n/), [, nl, fs, n] = h[0].trim().split(/\s+/).map(Number);
  const sig = h.slice(1, nl + 1).map((l) => { const f = l.trim().split(/\s+/), m = /^([\d.e-]+)(?:\((-?\d+)\))?/.exec(f[2]); return { fmt: f[1], gain: Number(m[1]), base: Number(m[2] ?? f[4] ?? 0), name: f[f.length - 1], uv: /mkv|uv/i.test(f[2]) }; });
  const b = readFileSync(`${path}.dat`), wide = sig[0].fmt === "16", d = wide ? new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) : b;
  return { fs, leads: sig.map((s) => s.name), units: sig[0].uv ? "uV" : "mV", signal: Array.from({ length: n }, (_, i) => sig.map((s, l) => (d[i * nl + l] - (wide ? 0 : 128) - s.base) / s.gain)) };
}
/** MIT annotation file: [sample, code]. Codes used here: 24 p, 1 N, 39 (. */
function marks(path) {
  const b = readFileSync(path), out = []; let t = 0;
  for (let i = 0; i + 1 < b.length;) {
    const w = b.readUInt16LE(i), code = w >> 10, gap = w & 1023; i += 2;
    if (!w) break;
    if (code === 59) { t += (b.readUInt16LE(i) << 16) | b.readUInt16LE(i + 2); i += 4; } else if (code === 63) i += gap + (gap & 1); else if (code >= 60) continue; else { t += gap; out.push([t, code]); }
  }
  return out;
}
const mid = (v) => { const a = [...v].sort((x, y) => x - y); return a.length % 2 ? a[a.length >> 1] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2; };
/** One time per wave from the twelve leads' own marks: the middle of a group. */
function agreed(all, fs) {
  const v = [...all].sort((a, b) => a.t - b.t), out = [];
  for (const x of v) { const g = out[out.length - 1]; if (g && x.t - g[g.length - 1].t < 0.06 * fs) g.push(x); else out.push([x]); }
  return out.filter((g) => g.length >= 4).map((g) => ({ t: mid(g.map((x) => x.t)) / fs, on: mid(g.map((x) => x.on)) / fs }));
}
/** Commas and line breaks inside quotes belong to the cell. */
function table(text) {
  const rows = []; let q = false, cell = "", row = [];
  for (const ch of `${text}\n`) { if (ch === '"') q = !q; else if (ch === "," && !q) { row.push(cell.trim()); cell = ""; } else if (ch === "\n" && !q) { row.push(cell.trim()); rows.push(row); row = []; cell = ""; } else cell += ch; }
  return rows.slice(1).filter((r) => r[0]);
}

/** Each ECG with its marks: p and q as {t: middle, on: start}, seconds. The ends of a recording are often left unmarked. */
function* fromLudb() {
  for (const r of table(readFileSync(`${ludb}/ludb.csv`, "utf8"))) {
    const id = r[0], d = record(`${ludb}/data/${id}`), P = [], Q = [];
    for (const l of ["i", "ii", "iii", "avr", "avl", "avf", "v1", "v2", "v3", "v4", "v5", "v6"]) {
      const m = marks(`${ludb}/data/${id}.${l}`);
      m.forEach(([t, c], i) => { const on = m[i - 1]?.[1] === 39 ? m[i - 1][0] : t; if (c === 24) P.push({ t, on }); else if (c === 1) Q.push({ t, on }); });
    }
    const p = agreed(P, d.fs), q = agreed(Q, d.fs);
    yield { id: `ludb ${id}`, d, p, q, from: Math.min(q[0]?.t ?? 9, p[0]?.t ?? 9) - 0.1, to: q[q.length - 1]?.t ?? 0, none: /fibrillation|flutter/i.test(r[3]), skip: p.length < 2 && !/fibrillation|flutter/i.test(r[3]) };
  }
}
function* fromIsp(part) {
  for (const r of table(readFileSync(`${isp}/${part}_isp_delineation_data.csv`, "utf8"))) {
    const d = record(`${isp}/${part}_data/${r[0]}`), all = [...r[3].matchAll(/\((\d), (\d+), (\d+)\)/g)].map((x) => x.slice(1).map(Number));
    const of = (k) => all.filter((x) => x[0] === k).map(([, a, b]) => ({ on: a / d.fs, t: (a + b) / 2 / d.fs })), p = of(0);
    yield { id: `isp ${part} ${r[0]}`, d, p, q: of(1), from: Math.min(...all.map((x) => x[1])) / d.fs - 0.04, to: Math.max(...all.map((x) => x[2])) / d.fs, none: !p.length };
  }
}

function check(list) {
  const T = { records: 0, read: 0, marked: 0, markedInRead: 0, found: 0, wrong: 0, wrongLone: 0 }, none = { records: 0, refused: 0 }, beats = { marked: 0, found: 0, wrong: 0 }, on = [], pr = [];
  for (const { id, d, p, q, from, to, none: noP, skip } of list) {
    const got = leadsFromDisplay(d); if (!got.ok) { console.log(id, got.problem); continue; }
    const set = got.set, rhythm = rhythmOf(set, detectBeats(set)), mb = medianBeat(set, rhythm), r = mb ? findAtria(set, rhythm, mb, beatTimings(mb, null, rhythm)) : { ok: false, problem: "no-beats" };
    const seen = rhythm.beats.map((b) => b.t), hit = q.filter((x) => seen.some((t) => Math.abs(t - x.t) < 0.1)).length;
    const off = seen.filter((t) => t > Math.min(from, q[0].t) - 0.02 && t < Math.max(to, q[q.length - 1].t) + 0.02 && !q.some((x) => Math.abs(t - x.t) < 0.1)).length;
    beats.marked += q.length; beats.found += hit; beats.wrong += off;
    if (talk && (hit < q.length || off)) console.log(id, "beats", hit, "of", q.length, "and", off, "wrong");
    if (skip) continue;
    if (noP) { none.records++; if (!r.ok) none.refused++; else if (talk) console.log(id, "has no P waves, yet", r.waves.length, "were found"); continue; }
    T.records++; T.marked += p.length;
    if (!r.ok) { if (talk) console.log(id, "refused:", r.problem); continue; }
    T.read++; T.markedInRead += p.length;
    const mine = r.waves.filter((w) => w.t > from && w.t < to), used = new Set();
    for (const x of p) {
      const w = mine.filter((v) => !used.has(v)).sort((u, v) => Math.abs(u.t - x.t) - Math.abs(v.t - x.t))[0];
      if (!w || Math.abs(w.t - x.t) >= 0.075) continue;
      used.add(w); T.found++; on.push((w.on - x.on) * 1000);
      const next = q.find((v) => v.on > x.on && v.on - x.on < 0.6); if (next && w.prMs) pr.push(w.prMs - (next.on - x.on) * 1000);
    }
    const extra = mine.filter((w) => !used.has(w)); T.wrong += extra.length; T.wrongLone += extra.filter((w) => w.beat === null).length;
    if (talk && (used.size < p.length || extra.length)) console.log(id, "missed", p.length - used.size, "wrong", extra.length, "of them lone", extra.filter((w) => w.beat === null).length);
  }
  const off = (v) => { const a = v.map(Math.abs).sort((x, y) => x - y); return { median: +a[a.length >> 1].toFixed(1), p90: +a[Math.floor(a.length * 0.9)].toFixed(1) }; };
  return { ...T, sensitivity: +(T.found / T.markedInRead).toFixed(4), precision: +(T.found / (T.found + T.wrong)).toFixed(4), onsetMs: off(on), prMs: off(pr), /** starts, beside theirs: how many in each 5 ms from -80 to 80 */ spread: Array.from({ length: 32 }, (_, i) => on.filter((v) => v >= -80 + 5 * i && v < -75 + 5 * i).length), withoutP: none, beats };
}
const out = { ludb: check(fromLudb()), isp: check([...fromIsp("test"), ...fromIsp("train")]), ispTest: check(fromIsp("test")) };
const text = JSON.stringify(out, null, 1).replace(/\[[\d,\s]+\]/g, (m) => m.replace(/\s+/g, " "));
console.log(text);
if (process.argv.includes("--write")) writeFileSync(new URL("../src/lib/see/atria-check.json", import.meta.url), text + "\n");
