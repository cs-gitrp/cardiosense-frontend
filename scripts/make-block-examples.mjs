// The two recordings behind "The beat that goes missing" (/learn/2avb), from PTB-XL 1.0.3 (Wagner et al., PhysioNet,
// CC BY 4.0): eight leads, 250 samples a second, whole microvolts. Nothing is smoothed or drawn by hand.
//   node scripts/make-block-examples.mjs <folder with 01222_hr.hea/.dat and 08048_hr.hea/.dat>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const dir = process.argv[2], out = new URL("../public/examples/block/", import.meta.url), KEEP = ["I", "II", "V1", "V2", "V3", "V4", "V5", "V6"];
mkdirSync(out, { recursive: true });
for (const id of ["01222", "08048"]) {
  const h = readFileSync(`${dir}/${id}_hr.hea`, "utf8").split(/\r?\n/), [, nl, fs, n] = h[0].split(" ").map(Number);
  const sig = h.slice(1, nl + 1).map((l) => { const f = l.split(/\s+/), m = /^([\d.]+)(?:\((-?\d+)\))?/.exec(f[2]); return { gain: Number(m[1]), base: Number(m[2] ?? 0), name: f[f.length - 1] }; });
  const b = readFileSync(`${dir}/${id}_hr.dat`), d = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  // two samples averaged into one: 500 a second becomes 250
  const uv = KEEP.map((lead) => { const l = sig.findIndex((s) => s.name === lead), v = (i) => ((d[i * nl + l] - sig[l].base) / sig[l].gain) * 1000; return Array.from({ length: n / 2 }, (_, i) => Math.round((v(2 * i) + v(2 * i + 1)) / 2)); });
  writeFileSync(new URL(`${Number(id)}.json`, out), JSON.stringify({ id: Number(id), fs: fs / 2, leads: KEEP, uv }));
}
