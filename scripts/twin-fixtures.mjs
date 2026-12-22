/** Stored real answers for the normal twin's tests and workbench (src/components/twin/fixtures).
 *    node scripts/twin-fixtures.mjs [API url, default http://localhost:8100]
 *  states.json            the `twin` block of every demo, and of two recordings that get none
 *  example-response.json  one whole /analyze answer (left bundle branch block), as the reading page receives it */
import { writeFileSync } from "node:fs";

const API = (process.argv[2] ?? "http://localhost:8100").replace(/\/+$/, "");
const OUT = new URL("../src/components/twin/fixtures/", import.meta.url);
const get = async (path, init) => {
  const r = await fetch(API + path, init);
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
  return r.json();
};
const upload = (signal, leads) => {
  const form = new FormData();
  form.append("files", new Blob([[leads.join(","), ...signal.map((row) => row.join(","))].join("\n")]), "ecg.csv");
  form.append("fs", "500");
  return get("/v1/ecg/analyze", { method: "POST", body: form });
};

const states = {};
let norm;
for (const s of await get("/v1/samples")) {
  const a = await get(`/v1/samples/${s.name}/analyze`);
  if (!a.twin) throw new Error(`${s.name}: no twin: does this server have the library?`);
  const key = s.name.split("_")[1];
  states[key] = { label: `${s.label} (${a.twin.status})`, twin: a.twin };
  if (key === "norm") norm = a;
  if (key === "clbbb") writeFileSync(new URL("example-response.json", OUT), JSON.stringify(a));
}
const { signal, leads } = norm.display;
states.partial = { label: "Only 6 seconds recorded (unavailable)", twin: (await upload(signal.slice(0, 3000), leads)).twin };
states.refused = {
  label: "Eight leads off (unavailable)",
  twin: (await upload(signal.map((r) => r.map((v, j) => (j < 8 ? 0 : v))), leads)).twin,
};
writeFileSync(new URL("states.json", OUT), JSON.stringify(states));
console.log(Object.entries(states).map(([k, v]) => `${k}: ${v.twin.status} ${v.twin.reason?.code ?? ""}`).join("\n"));
