#!/usr/bin/env node
/**
 * Downloads the PTB-XL records chosen in src/lib/cardiosense/findings/atlas/examples.json (made by
 * make-atlas-data.mjs) from PhysioNet (PTB-XL 1.0.3, CC BY 4.0, 100 Hz WFDB) and converts each into the ECG
 * viewer's format at public/atlas/<slug>/<ecg_id>.json:
 *   { meta: { ecg_id, source, licence, url }, ecg: { fs, leads, signal: [time][lead] in mV } }
 * Values are rounded to 0.01 mV (10 microvolts, a tenth of a small paper square) to keep each file small.
 * Raw downloads are kept outside the repo (default E:/chandan/.tools/data-ext/ptbxl-examples) and reused.
 *
 * Usage: node scripts/make-atlas-examples.mjs [--raw <dir>]
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const i = process.argv.indexOf("--raw");
const RAW = i > 0 ? process.argv[i + 1] : "E:/chandan/.tools/data-ext/ptbxl-examples";
const BASE = "https://physionet.org/files/ptb-xl/1.0.3/";
const examples = JSON.parse(readFileSync(resolve(ROOT, "src/lib/cardiosense/findings/atlas/examples.json"), "utf8"));
const LEADS = ["I", "II", "III", "AVR", "AVL", "AVF", "V1", "V2", "V3", "V4", "V5", "V6"];
const NAMES = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];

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

/** Reads a WFDB header and its format-16 signal file into [time][lead] millivolts, leads in NAMES order. */
function readWfdb(hea, dat) {
  const lines = hea.toString("utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("#"));
  const [, nsigS, fsS, nS] = lines[0].trim().split(/\s+/);
  const nsig = Number(nsigS);
  const fs = Number(fsS);
  const n = Number(nS);
  const sigs = lines.slice(1, 1 + nsig).map((l) => {
    const p = l.trim().split(/\s+/);
    if (p[1] !== "16") throw new Error(`Only WFDB format 16 is handled (got ${p[1]})`);
    const gainPart = p[2]; // e.g. 1000.0(0)/mV
    const gain = parseFloat(gainPart) || 200;
    const base = /\((-?\d+)\)/.exec(gainPart)?.[1];
    const baseline = base != null ? Number(base) : Number(p[4]);
    const units = /\/(\w+)/.exec(gainPart)?.[1] ?? "mV";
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
    signal[t] = order.map((k) => {
      const raw = dat.readInt16LE((t * nsig + k) * 2);
      return Math.round(((raw - sigs[k].baseline) / sigs[k].gain) * 100) / 100;
    });
  }
  return { fs, leads: NAMES, signal };
}

const jobs = [];
for (const [code, list] of Object.entries(examples.statements)) for (const ex of list) jobs.push({ code, ...ex });
const outRoot = resolve(ROOT, "public/atlas");
rmSync(outRoot, { recursive: true, force: true });

let done = 0;
let bytes = 0;
const queue = [...jobs];
async function worker() {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const hea = await fetchTo(`${BASE}${job.file}.hea`, resolve(RAW, `${job.file}.hea`));
    const dat = await fetchTo(`${BASE}${job.file}.dat`, resolve(RAW, `${job.file}.dat`));
    const ecg = readWfdb(hea, dat);
    if (ecg.signal.length !== ecg.fs * 10) throw new Error(`${job.file}: expected 10 s, got ${ecg.signal.length} samples`);
    const doc = {
      meta: { ecg_id: job.ecg_id, source: "PTB-XL 1.0.3", licence: "CC BY 4.0", url: `${BASE}${job.file}.hea` },
      ecg,
    };
    const out = resolve(ROOT, "public", job.path.replace(/^\//, ""));
    mkdirSync(dirname(out), { recursive: true });
    const text = JSON.stringify(doc);
    writeFileSync(out, text);
    bytes += text.length;
    done++;
  }
}
await Promise.all([worker(), worker(), worker()]);
console.log(`Wrote ${done} example files (${(bytes / 1e6).toFixed(1)} MB) into public/atlas.`);
