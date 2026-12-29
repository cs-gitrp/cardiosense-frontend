/**
 * The two things the heart-experiments page shows that come from real heartbeats, and from nobody's guess:
 *
 *   check     how often the rule in src/lib/keep/gap.ts is wrong, tried on the 18 day-long recordings of the
 *             MIT-BIH Normal Sinus Rhythm Database (their published beat marks)
 *   examples  two finished experiments made of one person's half-minutes, with the piece of ECG behind every card
 *
 *   node scripts/make-experiment-data.mjs <folder with the .hea and .atr files>
 *
 * Data: Moody GB, Mark RG and colleagues, PhysioNet, https://doi.org/10.13026/C2NK5R, Open Data Commons Attribution 1.0.
 * The person in the examples is the first record of the database, not a chosen one; every half-minute starts on the hour.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { called, groups, pairs } from "../src/lib/keep/gap.ts";

const dir = process.argv[2];
if (!dir) throw new Error("give the folder with the .hea and .atr files");
const SECONDS = 30, HOUR = 3600;

/** MIT annotation codes that mark a heartbeat (PhysioNet, ecgcodes.h). */
const BEAT = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 25, 30, 34, 35, 38, 41]);
function beats(buf, fs) {
  const out = [];
  let t = 0;
  for (let i = 0; i + 1 < buf.length;) {
    const w = buf.readUInt16LE(i), kind = w >> 10, d = w & 1023;
    i += 2;
    if (!w) break;
    if (kind === 59) { t += (buf.readUInt16LE(i) << 16) | buf.readUInt16LE(i + 2); i += 4; }
    else if (kind === 63) i += d + (d & 1);
    else if (kind < 60 || kind > 62) { t += d; if (BEAT.has(kind)) out.push(t / fs); }
  }
  return out;
}
function load(name) {
  const [first, ...rest] = readFileSync(join(dir, `${name}.hea`), "utf8").split("\n");
  const [, , fs, n, clock] = first.trim().split(/\s+/), [h, m, s] = clock.split(":").map(Number);
  return {
    name, fs: Number(fs), seconds: Number(n) / Number(fs), starts: h * HOUR + m * 60 + s,
    who: rest.find((l) => l.startsWith("#"))?.replace(/^#\s*/, "").trim() ?? "",
    beats: beats(readFileSync(join(dir, `${name}.atr`)), Number(fs)),
  };
}
/** Seconds into the recording of a clock time, the first time it comes round. */
const into = (r, clock) => (((clock - r.starts) % 86400) + 86400) % 86400;
/** The average heart rate of the half-minute from `from`, or null where beats are missing from it. */
function rate(r, from) {
  if (from < 0 || from + SECONDS > r.seconds) return null;
  const b = r.beats.filter((t) => t >= from && t < from + SECONDS);
  if (b.length < 12) return null;
  for (let i = 1; i < b.length; i++) if (b[i] - b[i - 1] > 2.5 || b[i] - b[i - 1] < 0.25) return null;
  return Math.round((60 * (b.length - 1)) / (b[b.length - 1] - b[0]));
}

const people = readdirSync(dir).filter((f) => /^\d+\.hea$/.test(f)).map((f) => load(f.slice(0, -4)));
if (people.length !== 18) throw new Error(`expected the 18 recordings, found ${people.length}`);

// ── check: the rule on real heartbeats ───────────────────────────
// a fixed stream of numbers, so the same files always give the same answer
let seed = 20261229;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(rnd() * list.length)];
const some = (list, n) => { const a = list.slice(); for (let i = 0; i < n; i++) { const j = i + Math.floor(rnd() * (a.length - i)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };

for (const p of people) {
  // waking hours, one half-minute from every minute of 10:00 to 17:00
  p.day = [];
  for (let c = 10 * HOUR; c < 17 * HOUR; c += 60) { const v = rate(p, into(p, c)); if (v != null) p.day.push(v); }
  // every hour of the 24, for pairs: an hour stands in for a day, two half-minutes from the same one
  p.hours = Array.from({ length: 24 }, (_, h) => {
    const v = [];
    for (let c = h * HOUR; c < (h + 1) * HOUR; c += 60) { const x = rate(p, into(p, c)); if (x != null) v.push(x); }
    return v;
  }).filter((v) => v.length >= 20);
}
const RUNS = 100000, SIZES = [5, 8, 12], SHIFTS = [5, 10, 15, 20];
const share = (fn) => { let k = 0; for (let i = 0; i < RUNS; i++) if (fn()) k++; return Number(((100 * k) / RUNS).toFixed(1)); };
const check = {
  source: "MIT-BIH Normal Sinus Rhythm Database, PhysioNet", url: "https://physionet.org/content/nsrdb/1.0.0/", people: people.length,
  hours: Math.round(people.reduce((s, p) => s + p.seconds, 0) / HOUR), runs: RUNS,
  halfMinutes: people.reduce((s, p) => s + p.day.length, 0),
  /** Sorted by a coin toss, so any difference found is a false one. */
  falseCalls: SIZES.map((n) => ({
    each: n,
    groups: share(() => { const v = some(pick(people).day, 2 * n); return called(groups(v.slice(0, n), v.slice(n))); }),
    pairs: share(() => { const h = some(pick(people).hours, n).map((v) => some(v, 2)); return called(pairs(h.map((v) => v[0]), h.map((v) => v[1]))); }),
  })),
  /** The same coin toss, looking after every new pair of readings and stopping at the first "difference". */
  peeking: { from: 3, to: 12, falseCalls: share(() => {
    const v = some(pick(people).day, 24);
    for (let n = 3; n <= 12; n++) if (called(groups(v.slice(0, n), v.slice(12, 12 + n)))) return true;
    return false;
  }) },
  /** A true difference of so many beats added to one side: how often the rule finds it. */
  finds: SIZES.map((n) => ({ each: n, by: SHIFTS.map((bpm) => ({
    bpm,
    groups: share(() => { const v = some(pick(people).day, 2 * n); return called(groups(v.slice(0, n).map((x) => x + bpm), v.slice(n))) === "higher"; }),
    pairs: share(() => { const h = some(pick(people).hours, n).map((v) => some(v, 2)); return called(pairs(h.map((v) => v[0] + bpm), h.map((v) => v[1]))) === "higher"; }),
  })) })),
};
console.log(JSON.stringify(check, null, 1));

// ── examples: one person's hours, on the hour ────────────────────
const ex = people[0];
const PIECE = 3.2;                                                     // seconds of ECG on a card
async function piece(from) {
  // format 212: two 12-bit samples in three bytes, one of each lead; 200 units to the millivolt
  const a = Math.round((from + 0.6) * ex.fs), n = Math.round(PIECE * ex.fs);
  const r = await fetch(`https://physionet.org/files/nsrdb/1.0.0/${ex.name}.dat`, { headers: { range: `bytes=${a * 3}-${(a + n) * 3 - 1}` } });
  if (r.status !== 206) throw new Error(`the recording answered ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer()), v = [];
  for (let i = 0; i + 2 < b.length; i += 3) { let x = b[i] | ((b[i + 1] & 15) << 8); if (x > 2047) x -= 4096; v.push(x / 200); }
  const mid = v.slice().sort((p, q) => p - q)[v.length >> 1];
  return v.map((x) => Number((x - mid).toFixed(2)));
}
async function side(hours) {
  const out = [];
  for (const h of hours) {
    const from = into(ex, h * HOUR), v = rate(ex, from);
    if (v == null) throw new Error(`no clean half-minute at ${h}:00`);
    out.push({ clock: `${String(h).padStart(2, "0")}:00`, value: v, piece: await piece(from) });
  }
  return out;
}
const examples = {
  who: "A 32-year-old man, the first recording in the MIT-BIH Normal Sinus Rhythm Database",
  source: "MIT-BIH Normal Sinus Rhythm Database, PhysioNet, Open Data Commons Attribution 1.0", url: check.url, fs: ex.fs,
  list: [
    { id: "night", sides: ["in the small hours", "around midday"], cards: [await side([1, 2, 3, 4, 5]), await side([11, 12, 13, 14, 15])] },
    { id: "afternoon", sides: ["in the morning", "in the afternoon"], cards: [await side([9, 10, 11, 12, 13]), await side([14, 15, 16, 17, 18])] },
  ],
};
if (ex.who !== "32 M") throw new Error(`the first recording is ${ex.who}`);
for (const e of examples.list) console.log(e.id, e.cards.map((s) => s.map((c) => c.value).join(" ")).join(" | "), groups(...e.cards.map((s) => s.map((c) => c.value))));
const at = new URL("../src/lib/keep/", import.meta.url);
writeFileSync(new URL("experiment-check.json", at), JSON.stringify(check, null, 1) + "\n");
writeFileSync(new URL("experiment-examples.json", at), JSON.stringify(examples) + "\n");
