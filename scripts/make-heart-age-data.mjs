// Heart age's numbers for the website, taken from the backend's results and never typed by hand:
//   node scripts/make-heart-age-data.mjs ../cardiosense-backend
// Reads ml/registry/heart-age-v1/bundle.json and ml/results/heart_age_repeat.json, writes src/components/age/data.json.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const backend = process.argv[2];
if (!backend) throw new Error("usage: node scripts/make-heart-age-data.mjs <backend checkout>");
const read = (p) => JSON.parse(readFileSync(join(backend, p), "utf8"));
const b = read("ml/registry/heart-age-v1/bundle.json");
const repeat = read("ml/results/heart_age_repeat.json");

const row = (s) => ({
  n: s.n, coverage: s.coverage, mae: s.mae, width: s.width_mean,
  gap: { p5: s.gap_percentiles["5"], median: s.gap_percentiles["50"], p95: s.gap_percentiles["95"] },
});
const set = (s) => ({
  overall: row(s.overall),
  bySex: Object.fromEntries(Object.entries(s.by_sex).map(([k, v]) => [k, row(v)])),
  byAge: Object.fromEntries(Object.entries(s.by_age).map(([k, v]) => [k, row(v)])),
});
const out = {
  from: "cardiosense-backend: ml/registry/heart-age-v1/bundle.json, ml/results/heart_age_repeat.json",
  model: { name: b.name, version: b.version, created: b.created },
  trainedOn: b.data.used.ten_second.train,
  calibratedOn: b.conformal.n_calib,
  test: set(b.results.test),
  external: Object.fromEntries(Object.entries(b.results.external).map(([k, v]) => [k, set(v)])),
  repeat: repeat.windows.within_7_days,
};
writeFileSync("src/components/age/data.json", JSON.stringify(out, null, 1) + "\n");
console.log("wrote src/components/age/data.json");
