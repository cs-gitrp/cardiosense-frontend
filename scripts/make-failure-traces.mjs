#!/usr/bin/env node
/**
 * Traces for the failure gallery (/evidence/<slug>): the first cases of each list in the backend's failures.json
 * (chosen there by a pre-registered rule, most confident first; never hand-picked here), downloaded from PhysioNet
 * (PTB-XL 1.0.3, CC BY 4.0, 100 Hz WFDB) and converted exactly as the atlas examples (scripts/make-atlas-examples.mjs):
 *   public/failures/<slug>/<ecg_id>.json  { meta: { ecg_id, source, licence, url }, ecg: { fs, leads, signal } }
 * and the list of what has a trace: src/lib/cardiosense/hood/data/failure-traces.json.
 * How many per list: TOP below (missed and false alarms 2 each, can't-tell positives 1), to keep the site small.
 * Raw downloads are shared with the atlas script's cache (E:/chandan/.tools/data-ext/ptbxl-examples) and reused.
 *
 * Usage: node scripts/make-failure-traces.mjs [--backend <repo>] [--raw <dir>]
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { slugFor } from "./atlas-lib.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BACKEND = arg("--backend", "E:/chandan/CardioSense/cs-be-map");
const RAW = arg("--raw", "E:/chandan/.tools/data-ext/ptbxl-examples");
const BASE = "https://physionet.org/files/ptb-xl/1.0.3/";
export const TOP = { missed: 2, false_alarms: 2, cant_tell_positives: 1 };
const LEADS = ["I", "II", "III", "AVR", "AVL", "AVF", "V1", "V2", "V3", "V4", "V5", "V6"];
const NAMES = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];

/** PTB-XL's 100 Hz file for an ecg_id: records100/00000/00218_lr */
const fileFor = (id) => `records100/${String(Math.floor(id / 1000) * 1000).padStart(5, "0")}/${String(id).padStart(5, "0")}_lr`;

async function fetchTo(url, path) {
  if (existsSync(path)) return readFileSync(path);
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      const buf = Buffer.from(await r.arrayBuffer());
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, buf);
      return buf;
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((ok) => setTimeout(ok, 1500 * attempt));
    }
  }
}

/** Same reader as make-atlas-examples.mjs: WFDB format 16 into [time][lead] mV, rounded to 0.01 mV. */
function readWfdb(hea, dat) {
  const lines = hea.toString("utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("#"));
  const [, nsigS, fsS, nS] = lines[0].trim().split(/\s+/);
  const nsig = Number(nsigS);
  const fs = Number(fsS);
  const n = Number(nS);
  const sigs = lines.slice(1, 1 + nsig).map((l) => {
    const p = l.trim().split(/\s+/);
    if (p[1] !== "16") throw new Error(`Only WFDB format 16 is handled (got ${p[1]})`);
    const gain = parseFloat(p[2]) || 200;
    const base = /\((-?\d+)\)/.exec(p[2])?.[1];
    const baseline = base != null ? Number(base) : Number(p[4]);
    const units = /\/(\w+)/.exec(p[2])?.[1] ?? "mV";
    return { gain, baseline, units, name: p[p.length - 1].toUpperCase() };
  });
  if (dat.length < n * nsig * 2) throw new Error(`Signal file too short: ${dat.length} bytes for ${n}x${nsig}`);
  const order = LEADS.map((L) => {
    const k = sigs.findIndex((s) => s.name === L);
    if (k < 0) throw new Error(`Lead ${L} missing`);
    if (sigs[k].units.toLowerCase() !== "mv") throw new Error(`Lead ${L} is in ${sigs[k].units}`);
    return k;
  });
  const signal = new Array(n);
  for (let t = 0; t < n; t++) {
    signal[t] = order.map((k) => Math.round(((dat.readInt16LE((t * nsig + k) * 2) - sigs[k].baseline) / sigs[k].gain) * 100) / 100);
  }
  return { fs, leads: NAMES, signal };
}

const failures = JSON.parse(readFileSync(resolve(BACKEND, "ml/results/evidence/failures.json"), "utf8"));
const index = {};
const jobs = [];
for (const [code, e] of Object.entries(failures.statements)) {
  const slug = slugFor(code);
  for (const [kind, n] of Object.entries(TOP)) {
    const ids = (e.cases[kind] ?? []).slice(0, n).map((c) => c.ecg_id);
    if (!ids.length) continue;
    (index[code] ??= {})[kind] = ids;
    for (const id of ids) jobs.push({ slug, id });
  }
}
const outRoot = resolve(ROOT, "public/failures");
rmSync(outRoot, { recursive: true, force: true });
const written = new Set();
let bytes = 0;
const queue = jobs.filter((j) => {
  const k = `${j.slug}/${j.id}`;
  if (written.has(k)) return false;
  written.add(k);
  return true;
});
const total = queue.length;
async function worker() {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const file = fileFor(job.id);
    const hea = await fetchTo(`${BASE}${file}.hea`, resolve(RAW, `${file}.hea`));
    const dat = await fetchTo(`${BASE}${file}.dat`, resolve(RAW, `${file}.dat`));
    const ecg = readWfdb(hea, dat);
    if (ecg.signal.length !== ecg.fs * 10) throw new Error(`${file}: expected 10 s, got ${ecg.signal.length} samples`);
    const doc = { meta: { ecg_id: job.id, source: "PTB-XL 1.0.3", licence: "CC BY 4.0", url: `${BASE}${file}.hea` }, ecg };
    const out = resolve(outRoot, job.slug, `${job.id}.json`);
    mkdirSync(dirname(out), { recursive: true });
    const text = JSON.stringify(doc);
    writeFileSync(out, text);
    bytes += text.length;
  }
}
await Promise.all([worker(), worker(), worker()]);
writeFileSync(resolve(ROOT, "src/lib/cardiosense/hood/data/failure-traces.json"), JSON.stringify({
  source: "ml/results/evidence/failures.json (first cases of each list, in the file's order)", top: TOP,
  path: "/failures/<slug>/<ecg_id>.json", statements: index,
}, null, 1) + "\n");
console.log(`Wrote ${total} traces (${(bytes / 1e6).toFixed(1)} MB) into public/failures.`);
