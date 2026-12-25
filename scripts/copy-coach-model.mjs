/**
 * Copy the camera coach model (backend ml/registry/camera-coach-v1) into public/models/coach/, checking SHA-256 twice:
 * the source against its bundle.json (an LFS pointer or a damaged file never reaches the site) and the copy after
 * writing. The browser checks it a third time before using it (src/lib/coach/model.worker.ts).
 *
 *   node scripts/copy-coach-model.mjs [path/to/camera-coach-v1]   (default: ../cardiosense-backend/ml/registry/...)
 *   node scripts/copy-coach-model.mjs --check                      (verify the copy only)
 *
 * Without the model the coach still works on its classical checks.
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "models", "coach");
const args = process.argv.slice(2);
const SRC = resolve(args.find((a) => !a.startsWith("--")) ?? join(ROOT, "..", "cardiosense-backend", "ml", "registry", "camera-coach-v1"));
const sha256 = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const fail = (m) => { console.error(`copy-coach-model: ${m}`); process.exit(1); };

if (!args.includes("--check")) {
  const b = JSON.parse(readFileSync(join(SRC, "bundle.json"), "utf8"));
  const f = join(SRC, b.model.file);
  if (sha256(f) !== b.model.sha256) fail(`${f} does not match the sha256 in its bundle.json`);
  mkdirSync(OUT, { recursive: true });
  copyFileSync(f, join(OUT, b.model.file));
  writeFileSync(join(OUT, "bundle.json"), JSON.stringify(b, null, 1) + "\n");
}
if (!existsSync(join(OUT, "bundle.json"))) fail("public/models/coach/bundle.json is missing");
const b = JSON.parse(readFileSync(join(OUT, "bundle.json"), "utf8"));
if (sha256(join(OUT, b.model.file)) !== b.model.sha256) fail("public/models/coach copy does not match its sha256");
console.log(`ok: ${b.name}, ${b.model.bytes} bytes, int8 ${b.model.int8}, score ships ${b.score_ships}, layout ships ${b.layout_ships}`);
