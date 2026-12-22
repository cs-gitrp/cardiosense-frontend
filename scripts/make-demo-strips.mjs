// Bakes public/home/demos.json: 5 s of one real lead per demo ECG, for the list on /read. Nothing is drawn by hand.
// node scripts/make-demo-strips.mjs [api]   (needs the API running)
import { writeFileSync } from 'node:fs'
const API = process.argv[2] || 'http://localhost:8100', FS = 125, SECONDS = 5
// the lead where a reader would look for it
const LEAD = { NORM: 'II', AFIB: 'II', CLBBB: 'V6', CRBBB: 'V1', IMI: 'III', AMI: 'V3', LVH: 'V5', '1AVB': 'II', PVC: 'II', PACE: 'V2', NDT: 'V5' }
const samples = await (await fetch(`${API}/v1/samples`)).json(), out = {}
for (const s of samples) {
  const a = await (await fetch(`${API}/v1/samples/${s.name}/analyze`)).json(), { fs, leads, signal, units } = a.display
  const lead = LEAD[s.label] && leads.includes(LEAD[s.label]) ? LEAD[s.label] : 'II', col = leads.indexOf(lead), y = signal.map((row) => row[col] ?? 0), k = units === 'uV' ? 1 : 1000
  const n = FS * SECONDS, step = fs / FS, med = [...y].sort((p, q) => p - q)[y.length >> 1], uv = []
  for (let i = 0; i < n; i++) { const from = Math.round(i * step), to = Math.max(from + 1, Math.round((i + 1) * step)); let best = y[from]; for (let j = from; j < to; j++) if (Math.abs(y[j] - med) > Math.abs(best - med)) best = y[j]; uv.push(Math.round((best - med) * k)) }
  out[s.name] = { lead, fs: FS, uv }
  console.log(s.label.padEnd(6), lead.padEnd(4), 'min', Math.min(...uv), 'max', Math.max(...uv), 'units', units, 'fs', fs)
}
writeFileSync(new URL('../public/home/demos.json', import.meta.url), JSON.stringify(out)); console.log('bytes', JSON.stringify(out).length)
