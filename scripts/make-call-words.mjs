// The word each finding's "likely" has earned, from the backend's results, never typed by hand:
//   node scripts/make-call-words.mjs ../cardiosense-backend   -> src/lib/cardiosense/call-words.json
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const r = JSON.parse(readFileSync(join(process.argv[2], "ml/results/evidence/call_accuracy.json"), "utf8"));
const out = {
  from: "cardiosense-backend ml/results/evidence/call_accuracy.json",
  minCalls: r.min_calls,
  overall: r.wording.fold10,
  findings: Object.fromEntries(Object.values(r.statements).map((s) => [s.code, {
    word: s.word, right: s.likely.right, calls: s.likely.calls, share: s.likely.share, ci95: s.likely.ci95,
  }])),
};
writeFileSync("src/lib/cardiosense/call-words.json", JSON.stringify(out, null, 1) + "\n");
console.log(Object.keys(out.findings).length, "findings");
