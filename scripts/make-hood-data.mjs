#!/usr/bin/env node
/**
 * Snapshots for the "under the hood" pages, copied from the backend repository (never typed in by hand):
 *
 *   public/map/*                     the model's map assets (ml/results/evidence/map), each checked against the
 *                                    SHA-256 in its meta.json; projection.npz stays on the server
 *   src/lib/cardiosense/hood/data/
 *     criteria.json                  ml/results/criteria_validation.json (the rule-level rows, fold 10 and fold 9)
 *     external.json                  ml/results/external/*.json (every external hospital's headline numbers)
 *     research-desk.json             the backend's research register with every figure resolved (api/research.py desk()):
 *                                    the research desk's copy for when GET /v1/research cannot be reached
 *     ptbxl.json                     PTB-XL's size, patients and recording dates (ptbxl_database.csv)
 *     proof.json                     the counts behind the proof wall, from the result files as committed
 *   src/lib/cardiosense/hood/fixtures/  (tests only)
 *     findings-log.json              ml/FINDINGS.md: the numbers on the pages are checked against it
 *     subgroups.json, failures-afib.json, map-golden.json  the API's evidence files and the served golden map
 *
 * Usage: node scripts/make-hood-data.mjs [--backend <repo>] [--meta <dir with ptbxl_database.csv>] [--only external|research|proof] [--python <exe>]
 *   --only <name>     rewrite that one snapshot alone (leaves the map assets and the other snapshots untouched)
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import { parseCsv } from "./atlas-lib.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BACKEND = arg("--backend", "E:/chandan/CardioSense/cardiosense-backend");
const META = arg("--meta", "E:/chandan/.tools/data-ext/ptbxl-meta");
const ML = resolve(BACKEND, "ml");
const OUT = resolve(ROOT, "src/lib/cardiosense/hood/data");
const FIX = resolve(ROOT, "src/lib/cardiosense/hood/fixtures");
mkdirSync(OUT, { recursive: true });
mkdirSync(FIX, { recursive: true });
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const write = (p, obj) => writeFileSync(p, JSON.stringify(obj, null, 1) + "\n");
const ONLY = arg("--only", null);
let commit = "unknown";
try {
  commit = execSync("git rev-parse --short HEAD", { cwd: BACKEND }).toString().trim();
} catch { /* not a git checkout */ }

// ------------------------------------------------------------------------------------------------ the map
if (!ONLY) {
const MAP_SRC = resolve(ML, "results/evidence/map");
const MAP_OUT = resolve(ROOT, "public/map");
const meta = readJson(resolve(MAP_SRC, "meta.json"));
rmSync(MAP_OUT, { recursive: true, force: true });
mkdirSync(MAP_OUT, { recursive: true });
let mapBytes = 0;
for (const [name, f] of Object.entries(meta.files)) {
  if (f.for === "server") continue;
  const buf = readFileSync(resolve(MAP_SRC, name));
  const sha = createHash("sha256").update(buf).digest("hex");
  if (sha !== f.sha256 || buf.length !== f.bytes) throw new Error(`${name} does not match meta.json (sha ${sha})`);
  writeFileSync(resolve(MAP_OUT, name), buf);
  mapBytes += buf.length;
}
copyFileSync(resolve(MAP_SRC, "meta.json"), resolve(MAP_OUT, "meta.json"));
mapBytes += readFileSync(resolve(MAP_OUT, "meta.json")).length;

// ------------------------------------------------------------------------------------------------ criteria
const cv = readJson(resolve(ML, "results/criteria_validation.json"));
const src = readFileSync(resolve(ML, "cardiosense_ml/criteria.py"), "utf8");
const names = Object.fromEntries(Array.from(src.matchAll(/_rule\("(\w+)",\s*"([^"]+)"/g), (m) => [m[1], m[2]]));
const kinds = Object.fromEntries(Array.from(src.matchAll(/\("(\w+)", _\w+_lead, "([^"]+)"/g), (m) => [m[1], m[2]]));
const ruleName = (r) => {
  if (names[r]) return names[r];
  const k = Object.keys(kinds).find((x) => r.startsWith(`${x}_`));
  if (!k) throw new Error(`no name for rule ${r} in criteria.py`);
  const terr = r.slice(k.length + 1);
  return terr === "any" ? `${kinds[k]}, any territory` : `${kinds[k]}, ${terr} leads`;
};
const KEEP = ["statements", "n", "n_measurable", "coverage", "n_positive", "n_met", "tp", "fp", "fn", "tn", "sensitivity",
  "sensitivity_ci95", "specificity", "specificity_ci95", "ppv", "ppv_ci95"];
write(resolve(OUT, "criteria.json"), {
  source: "ml/results/criteria_validation.json", commit, created_at: cv.created_at, code_commit: cv.code_commit,
  dataset: cv.dataset, bootstrap: cv.bootstrap,
  folds: Object.fromEntries(Object.entries(cv.folds).map(([f, d]) => [f, {
    n_records: d.n_records, n_failed: d.n_failed,
    rules: Object.fromEntries(Object.entries(d.rules).map(([r, v]) => [r, {
      name: ruleName(r), ...Object.fromEntries(KEEP.filter((k) => k in v).map((k) => [k, v[k]])) }])),
  }])),
});

console.log(`map: ${Object.keys(meta.files).length - 1} files + meta.json, ${(mapBytes / 1e6).toFixed(2)} MB in public/map`);
}
// ------------------------------------------------------------------------------------------------ external
if (!ONLY || ONLY === "external") {
const ext = resolve(ML, "results/external");
const served = [readJson(resolve(ext, "external_served.json")), readJson(resolve(ext, "external_served_ningbo.json")),
  readJson(resolve(ext, "external_served_sph.json"))];
const datasets = {};
for (const file of served) {
  for (const [name, d] of Object.entries(file.datasets)) {
    datasets[name] = {
      created_at: file.created_at, n_files: d.n_files, n_read: d.n_read, answered: d.answered,
      macro_auc_answered: d.macro_auc_answered, macro_auc_all_records: d.macro_auc_all_records,
      wrong_likely_per_record_mapped: d.wrong_likely_per_record_mapped, missed_per_record_mapped: d.missed_per_record_mapped,
      statements_scored: Object.keys(d.statements ?? {}).length, statements_mapped: file.statements.length,
      // each finding scored there: ECGs that had it, AUC on the answered records, its bootstrap 95% interval
      statements: Object.fromEntries(Object.entries(d.statements ?? {}).map(([code, v]) => [code, {
        n_pos: v.n_pos, auc: v.auc_answered, ci95: [v.ci95?.low ?? null, v.ci95?.high ?? null], n_resamples: v.ci95?.n_resamples ?? null,
      }])),
    };
  }
}
// each hospital beside home on the same findings, with one range per average; the copy in the repo stays until the
// backend carries the file
const macro = resolve(ext, "external_macro.json");
if (existsSync(macro)) write(resolve(OUT, "external-macro.json"), { source: "ml/results/external/external_macro.json", commit, ...readJson(macro) });
const cq = readJson(resolve(ext, "external_chongqing.json"));
const extra = readJson(resolve(ext, "extra_evals.json"));
const bundle = readJson(resolve(ML, "registry/ptbxl71-combined-v1/bundle.json"));
write(resolve(OUT, "external.json"), {
  source: "ml/results/external (external_served*.json, external_chongqing.json, extra_evals.json); PTB-XL from the combined bundle.json", commit,
  ptbxl_fold10: { bundle: bundle.name, dataset: bundle.test.dataset, macro_auc: bundle.test.macro_auc, statements: bundle.statements.length },
  served: datasets,
  chongqing: {
    dataset: cq.dataset, n_sample: cq.n_sample, answered: cq.answered,
    targets: Object.fromEntries(Object.entries(cq.targets).map(([k, v]) => [k, {
      positives: v.positives, any_infarct: v.any_infarct.auc, injury: v.injury.auc, ischaemia_st: v.ischaemia_st.auc,
      combined: v.combined?.auc ?? null,
    }])),
  },
  code_test: { dataset: extra.code_test.dataset, n: extra.code_test.n, answered: extra.code_test.answered,
    macro_auc: extra.code_test.macro_auc, statements: Object.keys(extra.code_test.statements).length },
});

}
// ------------------------------------------------------------------------------------------------ research
if (!ONLY || ONLY === "research") {
const findings = readFileSync(resolve(ML, "FINDINGS.md"), "utf8").replace(/\r\n/g, "\n");
write(resolve(FIX, "findings-log.json"), { source: "ml/FINDINGS.md", commit, findings });
// the register, resolved by the backend's own code, so the copy is exactly what GET /v1/research would serve
const PY = arg("--python", "E:/chandan/.tools/cardiosense-audit/venv/Scripts/python.exe");
const desk = execSync(`"${PY}" -c "import sys,json; sys.path[:0]=['.','ml']; from api.research import desk; print(json.dumps(desk()))"`,
  { cwd: BACKEND, maxBuffer: 64 * 1024 * 1024 }).toString();
// the page draws the register; the raw log and its bookkeeping stay out of what visitors download
const { findings: _log, findings_entries: _n, note: _note, ...register } = JSON.parse(desk);
register.experiments = register.experiments.map(({ findings_heading: _h, findings_note: _f, arm: _a, ...e }) => e);
write(resolve(OUT, "research-desk.json"), register);
}
// ------------------------------------------------------------------------------------------------ the proof wall
if (!ONLY || ONLY === "proof") {
// read as committed, so a result still being written next door never reaches the page
const said = (p) => JSON.parse(execSync(`git show HEAD:ml/${p}`, { cwd: BACKEND, maxBuffer: 64 * 1024 * 1024 }).toString());
const calls = said("results/evidence/call_accuracy.json"), macro = said("results/external/external_macro.json");
const beats = said("registry/beats-mitbih-v1/bundle.json").test.mitbih_ds2_mlii, photos = said("results/photo_refusal.json"), guide = said("results/guide_eval_live.json"), spoke = said("results/evidence/safety.json");
const age = readJson(resolve(ROOT, "src/components/age/data.json")), away = Object.values(age.external).map((d) => d.overall);
const per = Object.values(calls.statements), sites = Object.entries(macro.sites);
const span = (xs) => [Math.min(...xs), Math.max(...xs)];
write(resolve(OUT, "proof.json"), {
  commit,
  unlikely: { file: "ml/results/evidence/call_accuracy.json", ecgs: calls.n, findings: per.length, n: calls.all.unlikely.calls, right: calls.all.unlikely.right,
    ci95: calls.all.unlikely.ci95, always_no: 1 - per.reduce((a, s) => a + s.positives, 0) / (per.length * calls.n) },
  abroad: { file: "ml/results/external/external_macro.json", n: sites.reduce((a, [, s]) => a + s.n_answered, 0),
    sites: sites.map(([id, s]) => ({ id, n: s.n_answered, auc: s.there.auc })), auc: span(sites.map(([, s]) => s.there.auc)), home: span(sites.map(([, s]) => s.home.auc)) },
  age: { file: "ml/registry/heart-age-v1/bundle.json", n: age.test.overall.n, right: Math.round(age.test.overall.coverage * age.test.overall.n), mae: age.test.overall.mae,
    away: { n: away.reduce((a, d) => a + d.n, 0), held: span(away.map((d) => d.coverage)) } },
  beats: { file: "ml/registry/beats-mitbih-v1/bundle.json", n: beats.classes.V.true, right: beats.classes.V.tp, ci95: beats.classes.V.se_ci95, beats: beats.beats,
    recordings: beats.records, precision: beats.classes.V.ppv, ordinary: beats.classes.N.se, upper: beats.classes.S.se },
  likely: { file: "ml/results/evidence/call_accuracy.json", ecgs: calls.n, n: calls.wording.fold10.likely.calls, right: calls.wording.fold10.likely.right,
    ci95: calls.wording.fold10.likely.ci95, words: calls.wording.fold10.likely.findings, findings: per.length },
  photos: { file: "ml/results/photo_refusal.json", n: photos.n, right: photos.refused, told_ecg: photos.wording.told_it_holds_an_ecg },
  red: { file: "ml/results/guide_eval_live.json", n: guide.summary.red_flag_routing.n, right: guide.summary.red_flag_routing.pass, false_alarms: guide.summary.red_flag_false_alarms,
    questions: guide.summary.n, invented: guide.summary.invented_facts, date: guide.date },
  infarcts: { file: "ml/results/evidence/safety.json", n: spoke.fold10.sure_infarct.names_it.n, named: spoke.fold10.sure_infarct.names_it.count, unsettled: spoke.fold10.sure_infarct.unsettled.count,
    quiet: spoke.fold10.sure_infarct.silent.count, others: spoke.fold10.no_such_label.anything_unsettled.n, nudged: spoke.fold10.no_such_label.anything_unsettled.count, miscalled: spoke.fold10.no_such_label.names_it.count,
    set_on: spoke.fold9_no_such_label.n, version: spoke.version, looks: spoke.tried_before.length + 1 },
});
}
if (!ONLY) {

// ------------------------------------------------------------------------------------------------ PTB-XL facts
if (existsSync(resolve(META, "ptbxl_database.csv"))) {
  const db = parseCsv(readFileSync(resolve(META, "ptbxl_database.csv"), "utf8"));
  const dates = db.map((r) => r.recording_date).filter(Boolean).sort();
  write(resolve(OUT, "ptbxl.json"), {
    source: "PTB-XL 1.0.3 ptbxl_database.csv", records: db.length,
    patients: new Set(db.map((r) => r.patient_id)).size,
    first_year: Number(dates[0].slice(0, 4)), last_year: Number(dates[dates.length - 1].slice(0, 4)),
    test_fold_records: db.filter((r) => r.strat_fold === "10").length,
  });
} else if (!existsSync(resolve(OUT, "ptbxl.json"))) {
  throw new Error(`ptbxl_database.csv not found in ${META} and no earlier snapshot`);
}

// ------------------------------------------------------------------------------------------------ test fixtures
copyFileSync(resolve(ML, "results/evidence/subgroups.json"), resolve(FIX, "subgroups.json"));
const fail = readJson(resolve(ML, "results/evidence/failures.json"));
const { statements, ...head } = fail;
write(resolve(FIX, "failures-afib.json"), { ...head, statement: statements.AFIB, codes: Object.keys(statements) });
const golden = readJson(resolve(BACKEND, "api/tests/data/served_golden.json"));
write(resolve(FIX, "map-golden.json"), Object.fromEntries(Object.entries(golden).filter(([, v]) => v.map).map(([k, v]) => [k, v.map])));

}
console.log(`snapshots from ${BACKEND} @ ${commit}: ${readdirSync(OUT).join(", ")}`);
