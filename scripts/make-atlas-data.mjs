#!/usr/bin/env node
/**
 * Builds the atlas snapshots (src/lib/cardiosense/findings/atlas/*.json) from files other programs wrote:
 *
 *   prevalence.json  how often each of the 71 statements appears in PTB-XL (all 21,799 records), from
 *                    ptbxl_database.csv + scp_statements.csv. A record counts for a statement when the
 *                    statement is among its scp_codes at any likelihood (the PTB-XL benchmark's rule).
 *   model-test.json  how well the served model reads each statement on the PTB-XL test fold, copied from the
 *                    backend bundle (ml/registry/<bundle>/bundle.json). Nothing is recomputed.
 *   examples.json    which fold-10 (test fold, cardiologist-validated) records the atlas shows for each statement.
 *                    Deterministic: highest likelihood for that statement first, then records with no noted
 *                    noise or electrode problem, then the lowest ecg_id. One example for every statement with a
 *                    fold-10 positive, up to five for the 25 most common statements.
 *
 * Usage: node scripts/make-atlas-data.mjs [--meta <dir with ptbxl_database.csv>] [--bundle <bundle.json>]
 * Then:  node scripts/make-atlas-examples.mjs   (downloads and converts the chosen records)
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv, parseScpCodes, slugFor } from "./atlas-lib.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const META = arg("--meta", "E:/chandan/.tools/data-ext/ptbxl-meta");
const BUNDLE = arg("--bundle", "E:/chandan/CardioSense/cardiosense-backend/ml/registry/ptbxl71-combined-v1/bundle.json");
const OUT = resolve(ROOT, "src/lib/cardiosense/findings/atlas");
const TOP_N = 25;
const MAX_EXAMPLES = 5;
const TEST_FOLD = 10;

const bundle = JSON.parse(readFileSync(BUNDLE, "utf8"));
const codes = bundle.statements.map((s) => s.code);
if (codes.length !== 71) throw new Error(`Expected 71 statements in the bundle, got ${codes.length}`);

const db = parseCsv(readFileSync(resolve(META, "ptbxl_database.csv"), "utf8"));
const scp = parseCsv(readFileSync(resolve(META, "scp_statements.csv"), "utf8"));
const scpByCode = new Map(scp.map((r) => [r[""], r]));
for (const c of codes) if (!scpByCode.has(c)) throw new Error(`${c} is not in scp_statements.csv`);

const total = db.length;
const count = Object.fromEntries(codes.map((c) => [c, 0]));
const testCount = Object.fromEntries(codes.map((c) => [c, 0]));
const candidates = Object.fromEntries(codes.map((c) => [c, []]));
let testRecords = 0;
const problemCols = ["baseline_drift", "static_noise", "burst_noise", "electrodes_problems"];

for (const r of db) {
  const labels = parseScpCodes(r.scp_codes);
  const fold = Number(r.strat_fold);
  const isTest = fold === TEST_FOLD;
  if (isTest) testRecords++;
  for (const [code, likelihood] of Object.entries(labels)) {
    if (!(code in count)) continue;
    count[code]++;
    if (!isTest) continue;
    testCount[code]++;
    if (r.validated_by_human !== "True") continue;
    candidates[code].push({
      ecg_id: Number(r.ecg_id),
      likelihood,
      clean: problemCols.every((k) => !r[k].trim()),
      file: r.filename_lr,
      labels,
    });
  }
}

// Cross-check: our fold-10 counts must equal the bundle's test positives, or the two files disagree.
for (const s of bundle.statements) {
  if (s.test.positives !== testCount[s.code]) {
    throw new Error(`${s.code}: fold-10 count ${testCount[s.code]} but the bundle says ${s.test.positives} test positives`);
  }
}
if (bundle.statements[0].test.n !== testRecords) throw new Error(`fold-10 size ${testRecords} vs bundle n ${bundle.statements[0].test.n}`);

const rank = [...codes].sort((a, b) => count[b] - count[a] || a.localeCompare(b));
const common = new Set(rank.slice(0, TOP_N));

const prevalence = {
  source: "PTB-XL 1.0.3 (ptbxl_database.csv, scp_statements.csv)",
  rule: "a record counts when the statement is among its scp_codes, at any likelihood",
  records: total,
  testFold: TEST_FOLD,
  testRecords,
  statements: Object.fromEntries(
    codes.map((c) => [c, {
      records: count[c],
      share: count[c] / total,
      rank: rank.indexOf(c) + 1,
      testRecords: testCount[c],
      description: scpByCode.get(c).description,
      kind: scpByCode.get(c).diagnostic === "1.0" ? "diagnostic" : scpByCode.get(c).form === "1.0" ? "form" : "rhythm",
    }]),
  ),
};

const MIN_POS = 10;
const modelTest = {
  bundle: `${bundle.name} ${bundle.version}`,
  created: bundle.created,
  dataset: bundle.test.dataset,
  thresholdRule: bundle.threshold_rule,
  minPositives: MIN_POS,
  statements: Object.fromEntries(
    bundle.statements.map((s) => [s.code, {
      name: s.name,
      auc: s.test.auc,
      aucCi95: s.test.auc_ci95,
      positives: s.test.positives,
      n: s.test.n,
      sensitivity: s.test.sensitivity ?? null,
      specificity: s.test.specificity ?? null,
      ppv: s.test.ppv ?? null,
      threshold: s.threshold ?? null,
      tooFew: s.test.positives < MIN_POS,
    }]),
  ),
};

const examples = {
  source: "PTB-XL 1.0.3, test fold 10 (cardiologist-validated), 100 Hz records from PhysioNet",
  licence: "CC BY 4.0",
  rule: "highest likelihood for the statement, then no noted noise or electrode problem, then lowest ecg_id; up to 5 for the 25 most common statements, else 1",
  statements: Object.fromEntries(
    codes.map((c) => {
      const want = common.has(c) ? MAX_EXAMPLES : 1;
      const picked = candidates[c]
        .sort((a, b) => b.likelihood - a.likelihood || Number(b.clean) - Number(a.clean) || a.ecg_id - b.ecg_id)
        .slice(0, want)
        .map((x) => ({
          ecg_id: x.ecg_id,
          likelihood: x.likelihood,
          file: x.file,
          path: `/atlas/${slugFor(c)}/${x.ecg_id}.json`,
          labels: Object.keys(x.labels).filter((k) => k in count),
        }));
      return [c, picked];
    }),
  ),
};

mkdirSync(OUT, { recursive: true });
const write = (name, obj) => writeFileSync(resolve(OUT, name), JSON.stringify(obj, null, 1) + "\n");
write("prevalence.json", prevalence);
write("model-test.json", modelTest);
write("examples.json", examples);
const withEx = codes.filter((c) => examples.statements[c].length > 0);
const nFiles = withEx.reduce((n, c) => n + examples.statements[c].length, 0);
console.log(`${total} records, fold 10: ${testRecords}. ${withEx.length}/71 statements have examples (${nFiles} files). Without: ${codes.filter((c) => !examples.statements[c].length).join(", ") || "none"}`);
