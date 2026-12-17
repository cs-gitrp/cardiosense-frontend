/**
 * Copy the served light model (ptbxl71-light-v1) into public/models/light/ for the in-browser playground, with a
 * trimmed bundle.json (statements, cut-offs, temperatures, the default conformal fit) and SHA-256 checks:
 *   1. the source ONNX must match the sha256 its own bundle.json records (so a git LFS pointer or a corrupted file
 *      never reaches the site);
 *   2. the copy must match it again after writing;
 *   3. the trimmed bundle records the sha256, which the browser re-checks before it trusts the file.
 * Also copies ONNX Runtime Web (its WASM-only ES module and runtime) from node_modules into public/models/ort/, so the
 * page loads it from its own origin (no CDN; works offline once cached).
 *
 *   node scripts/copy-light-model.mjs [path/to/ptbxl71-light-v1]   (default: ../cardiosense-backend/ml/registry/...)
 *   node scripts/copy-light-model.mjs --check                      (verify the copies only, change nothing)
 *   node scripts/copy-light-model.mjs --ort                        (ONNX Runtime only: runs before dev and build;
 *                                                                    the model itself is kept in git LFS)
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "models", "light");
const ORT_OUT = join(ROOT, "public", "models", "ort");
// the WASM-only build that loads its runtime from wasmPaths, plus that runtime: loaded by the worker at run time, so
// the bundler never touches them (Next 14's minifier cannot parse onnxruntime-web's self-referencing .mjs bundle)
const ORT_FILES = ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"];
const args = process.argv.slice(2);
const checkOnly = args.includes("--check");
const ortOnly = args.includes("--ort");
const SRC = resolve(args.find((a) => !a.startsWith("--")) ?? join(ROOT, "..", "cardiosense-backend", "ml", "registry", "ptbxl71-light-v1"));

const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const fail = (msg) => { console.error(`copy-light-model: ${msg}`); process.exit(1); };

/** The parts of bundle.json the browser needs, nothing else. */
export function trimBundle(b) {
  if (!Array.isArray(b.models) || b.models.length !== 1) fail("expected a bundle with exactly one member model");
  const m = b.models[0];
  if (m.prep !== "scratch" || m.output !== "logits") fail(`unexpected member: prep ${m.prep}, output ${m.output}`);
  if (m.temperatures.length !== b.statements.length) fail("temperatures and statements differ in length");
  const alpha = b.conformal?.default_alpha;
  const fit = b.conformal?.fits?.[alpha];
  if (!fit) fail("the bundle has no conformal fit for its default alpha");
  for (const k of ["q_pos", "q_neg", "alpha", "alpha_neg", "n_pos", "n_neg"]) {
    if (fit[k].length !== b.statements.length) fail(`conformal ${k} has the wrong length`);
  }
  return {
    name: b.name,
    version: b.version,
    source: "cardiosense-backend ml/registry/ptbxl71-light-v1/bundle.json, trimmed by scripts/copy-light-model.mjs",
    input: { leads: b.input.leads, units: b.input.units, min_seconds: b.input.min_seconds, max_seconds: m.max_seconds, fs: m.fs },
    model: { file: m.file, sha256: m.sha256, bytes: m.bytes, prep: m.prep, output: m.output, temperatures: m.temperatures },
    test: { dataset: b.test.dataset, macro_auc: b.test.macro_auc, macro_auc_ci95: [b.test.macro_auc_ci95.low, b.test.macro_auc_ci95.high] },
    threshold_rule: b.threshold_rule,
    statements: b.statements.map((s) => ({ code: s.code, name: s.name, threshold: s.threshold, test_auc: s.test?.auc ?? null })),
    conformal: { alpha, promise: b.conformal.promise, method: b.conformal.method, fit },
    limitations: b.limitations,
    intended_use: b.intended_use,
  };
}

function main() {
  const lightJson = join(OUT, "bundle.json");
  if (!checkOnly && !ortOnly) {
    const bundlePath = join(SRC, "bundle.json");
    if (!existsSync(bundlePath)) fail(`no bundle.json in ${SRC}`);
    const b = JSON.parse(readFileSync(bundlePath, "utf8"));
    const trimmed = trimBundle(b);
    const onnx = join(SRC, trimmed.model.file);
    if (sha256(onnx) !== trimmed.model.sha256) fail(`${onnx} does not match the sha256 in its bundle.json`);
    mkdirSync(OUT, { recursive: true });
    copyFileSync(onnx, join(OUT, trimmed.model.file));
    writeFileSync(lightJson, JSON.stringify(trimmed, null, 1) + "\n");
  }
  if (!checkOnly || ortOnly) copyOrt();
  if (ortOnly) { console.log("ok: onnxruntime-web copied to public/models/ort/"); return; }
  checkAll(lightJson);
}

/** ONNX Runtime Web from node_modules: generated, not committed (public/models/ort/ is git-ignored). */
function copyOrt() {
    mkdirSync(ORT_OUT, { recursive: true });
    const ortDir = join(ROOT, "node_modules", "onnxruntime-web", "dist");
    const ortVersion = JSON.parse(readFileSync(join(ROOT, "node_modules", "onnxruntime-web", "package.json"), "utf8")).version;
    const files = {};
    for (const f of ORT_FILES) {
      copyFileSync(join(ortDir, f), join(ORT_OUT, f));
      files[f] = sha256(join(ortDir, f));
    }
    writeFileSync(join(ORT_OUT, "manifest.json"), JSON.stringify({ package: "onnxruntime-web", version: ortVersion, files }, null, 1) + "\n");
}

function checkAll(lightJson) {
  // check what is on disk now
  if (!existsSync(lightJson)) fail("public/models/light/bundle.json is missing: run without --check first");
  const t = JSON.parse(readFileSync(lightJson, "utf8"));
  const got = sha256(join(OUT, t.model.file));
  if (got !== t.model.sha256) fail(`public/models/light/${t.model.file} sha256 ${got} != ${t.model.sha256}`);
  const man = JSON.parse(readFileSync(join(ORT_OUT, "manifest.json"), "utf8"));
  for (const [f, h] of Object.entries(man.files)) {
    if (sha256(join(ORT_OUT, f)) !== h) fail(`public/models/ort/${f} does not match its manifest`);
  }
  console.log(`ok: ${t.name} ${t.version}, ${t.statements.length} statements, ${t.model.file} sha256 ${got.slice(0, 12)}…; ort ${man.version}`);
}

main();
