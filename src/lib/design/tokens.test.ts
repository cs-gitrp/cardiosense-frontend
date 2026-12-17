import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Contrast claims in globals.css are checked here, for both themes, so a palette change cannot quietly break AA.
const css = readFileSync(join(__dirname, "../../app/globals.css"), "utf8");

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf("\n}", start));
  const out: Record<string, string> = {};
  Array.from(body.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)).forEach((m) => { out[m[1]] = m[2]; });
  return out;
}
const light = block(":root");
const dark = { ...light, ...block(':root[data-theme="dark"]') };

function lum(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a: string, b: string) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const TEXT = ["--ink", "--ink-2", "--ink-3", "--heart", "--likely", "--unsure", "--unlikely", "--ok", "--danger"];
const SURFACES = ["--bg", "--surface", "--surface-2"];

describe.each([["light", light], ["dark", dark]] as const)("%s theme", (_name, t) => {
  it.each(TEXT)("%s reads at 4.5:1 or more on every surface", (fg) => {
    for (const bg of SURFACES) expect(ratio(t[fg], t[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  });
  it("button text on the heart colour reads at 4.5:1", () => {
    expect(ratio(t["--on-heart"], t["--heart"])).toBeGreaterThanOrEqual(4.5);
  });
  it("the trace stands out from the paper", () => {
    expect(ratio(t["--trace"], t["--paper"])).toBeGreaterThanOrEqual(7);
  });
});
