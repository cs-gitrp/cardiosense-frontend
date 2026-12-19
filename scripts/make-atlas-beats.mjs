// Bakes the traces of the heart atlas (/learn): one real lead per finding, from the PTB-XL examples already in
// public/atlas (make-atlas-examples.mjs). Nothing is drawn by hand.
//   public/home/atlas-beats.json            the signals, whole numbers of 10 microvolts, 100 a second
//   src/components/learn/atlas-beats.json   for layout before they load: lead, record, how much room, height above/below the line
// Every value is the recording's own; only one constant per strip is taken off, so its resting line sits at zero.
// node scripts/make-atlas-beats.mjs
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import "./app-ts.mjs";

const { leadsFromDisplay, detectBeats, rhythmOf } = await import("../src/lib/see/signal.ts");
const root = new URL("../", import.meta.url);
const json = (p) => JSON.parse(readFileSync(new URL(p, root), "utf8"));
const examples = json("src/lib/cardiosense/findings/atlas/examples.json").statements;

// Seconds baked for each amount of room on the page. All traces share one scale, so a finding that needs more time to
// show itself (a rhythm) gets more room, not a squeezed line. "full" is the strip that opens a chapter.
const SECONDS = { one: 2.3, half: 3.6, two: 4.8, full: 9.4 };

// In the order shown: finding, lead, room, [which of its examples], [where to start, in seconds].
// The lead is where a reader would look, following the finding's own "how to spot it" text (library.ts):
// rhythms in II (P waves upright); right bundle in V1, left bundle in V6, the fascicles in III where they point opposite
// ways; voltage in V5; atria in II; each infarct, injury or ischemia in a lead over the wall it names (inferior III/aVF,
// septal V2, anterior V3/V4, lateral V5/V6/aVL; posterior in V2, its mirror image); T and ST changes in V5 unless this
// person's change sits elsewhere. "early" asks for a window that contains an early or odd beat.
const TABLE = [
  ["NORM", "II", "full"],

  ["AFIB", "II", "full", 3],
  ["SR", "II", "one"], ["SBRAD", "II", "two", 2],
  ["SARRH", "II", "two", 4], ["STACH", "II", "one", 4],
  ["AFLT", "II", "two"], ["PSVT", "II", "one"],
  ["SVTAC", "II", "one"], ["SVARR", "II", "two", 0, "early"],
  ["PAC", "II", "half", 0, "early"], ["PVC", "II", "half", 3, "early"],
  ["PRC(S)", "II", "two", 0, "early"], ["PACE", "V6", "one"],
  ["BIGU", "II", "half", 0, "early"], ["TRIGU", "II", "half", 0, "early"],

  ["CLBBB", "V6", "full", 1],
  ["1AVB", "II", "one"], ["2AVB", "II", "two"],
  ["3AVB", "II", "two"], ["LPR", "II", "one"],
  ["CRBBB", "V1", "half", 3], ["IRBBB", "V1", "half"],
  ["ILBBB", "V6", "one"], ["LAFB", "III", "one"], ["LPFB", "III", "one"],
  ["IVCD", "V3", "half", 3], ["WPW", "II", "half"],

  ["LVH", "V5", "full", 4],
  ["VCLVH", "V5", "one", 2], ["RVH", "V1", "one"], ["SEHYP", "V2", "one"],
  ["LAO/LAE", "II", "one"], ["RAO/RAE", "II", "two"],

  ["IMI", "III", "full", 1],
  ["AMI", "V2", "one"], ["ASMI", "V2", "one", 3], ["ALMI", "V5", "one"],
  ["LMI", "aVL", "one"], ["ILMI", "aVF", "one", 4], ["IPMI", "V1", "one"],
  ["IPLMI", "aVF", "half"], ["PMI", "V2", "half"],
  ["INJAS", "V2", "one"], ["INJAL", "V4", "one"], ["INJIN", "II", "one"],
  ["INJIL", "V6", "half"], ["INJLA", "V5", "half"],
  ["ISCAS", "V3", "one"], ["ISCAN", "V3", "one"], ["ISCAL", "V5", "one", 2],
  ["ISCIN", "III", "one"], ["ISCIL", "V6", "one"], ["ISCLA", "V6", "one"],
  ["ISC_", "V5", "half", 1], ["ANEUR", "V4", "half"],

  ["INVT", "V4", "full"],
  ["HVOLT", "V5", "half"], ["LVOLT", "II", "half"],
  ["LNGQT", "V3", "half"], ["QWAVE", "III", "half", 1],
  ["ABQRS", "III", "one"], ["LOWT", "V5", "one"], ["TAB_", "aVF", "one"],
  ["NT_", "V5", "one"], ["NDT", "V5", "one", 1], ["NST_", "V5", "one", 4],
  ["STD_", "V5", "half", 2], ["STE_", "V2", "half"],
  ["DIG", "V5", "half"], ["EL", "V5", "half"],
];

const FS = 100, signals = {}, layout = {};
for (const [code, lead, room, pick = 0, want] of TABLE) {
  const ex = examples[code]?.[pick];
  if (!ex || !existsSync(new URL(`public${ex.path}`, root))) { console.log(code, "has no example, left out"); continue; }
  const { ecg } = json(`public${ex.path}`), { set } = leadsFromDisplay({ ...ecg, units: "mV" }), y = set.leads[lead];
  const peaks = detectBeats(set), { beats } = rhythmOf(set, peaks), len = Math.round(SECONDS[room] * FS);
  const level = (s) => { const a = Array.from(y.slice(Math.max(0, s - 9), Math.max(1, s - 6))); return a.reduce((p, q) => p + q, 0) / a.length; };   // just before the QRS
  const inside = (from) => beats.filter((b) => b.sample - 9 >= from && b.sample < from + len);
  // the steadiest stretch that starts a breath before a beat (and shows the odd beat, where that is the point)
  let best = null;
  for (const b of beats) {
    const from = Math.min(b.sample - 42, y.length - len); if (from < 0) continue;
    const on = inside(from).filter((x) => x.sample < from + len - 9), levels = on.map((x) => level(x.sample)), odd = on.findIndex((x) => x.early || x.shape === "different");
    const next = beats.find((x) => x.shape === "different" && x.sample >= from + len - 9 && x.sample < from + len + 25);   // an odd beat starts at the very end: stop short of it
    if (!on.length) continue;
    let cost = Math.max(...levels) - Math.min(...levels);
    if (next) cost += 0.5;
    if (want === "early" && (odd < 1 || odd > on.length - 2)) cost += 10;
    if (want !== "early" && room !== "full" && !["AFIB", "SARRH", "2AVB"].includes(code) && odd >= 0) cost += 1;
    if (!best || cost < best.cost - 0.02) best = { cost, from, levels, end: next ? next.sample - 26 : from + len };
  }
  best ??= { from: 0, levels: peaks.map(level), end: len };
  const zero = [...best.levels].sort((a, b) => a - b)[best.levels.length >> 1];
  const uv = Array.from(y.slice(best.from, best.end), (v) => Math.round((v - zero) * 100));
  const r = inside(best.from).find((b) => b.shape === "same" && b.sample - best.from >= 32 && best.from + len - b.sample >= 46)?.sample;
  signals[code] = { r: r == null ? 42 : r - best.from, y: uv };
  layout[code] = { lead, id: ex.ecg_id, room, up: Math.max(0.2, Math.max(...uv) / 100), dn: Math.max(0.15, -Math.min(...uv) / 100) };
  console.log(code.padEnd(8), lead.padEnd(4), String(ex.ecg_id).padEnd(6), room.padEnd(5), `from ${(best.from / FS).toFixed(2)} s`, `drift ${best.cost?.toFixed(2)}`, `up ${layout[code].up} dn ${layout[code].dn}`);
}
const out = JSON.stringify({ fs: FS, source: "PTB-XL 1.0.3, CC BY 4.0", strips: signals });
writeFileSync(new URL("public/home/atlas-beats.json", root), out);
writeFileSync(new URL("src/components/learn/atlas-beats.json", root), `{\n${Object.entries(layout).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n}\n`);
console.log(Object.keys(signals).length, "findings,", out.length, "bytes");
