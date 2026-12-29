import { curly } from "@/lib/curly";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lang, Lens } from "@/lib/prefs/prefs";
import { fair } from "@/lib/cardiosense/hood/fair";
import external from "@/lib/cardiosense/hood/data/external.json";
import ptbxl from "@/lib/cardiosense/hood/data/ptbxl.json";
import { BUILT, figure, figuresOf, percent } from "@/lib/cardiosense/hood/desk";
import { IMAGE_DB } from "@/lib/cardiosense/hood/datasets";
import { inventedNumbers, pageText } from "@/lib/cardiosense/hood/testFacts";
import Research from "./Research";
import DataMap, { SITES } from "../data/DataMap";
import { SOURCES } from "@/lib/cardiosense/hood/sources";

afterEach(cleanup);
const ui = (el: React.ReactElement, lens: Lens = "me", lang: Lang = "en") =>
  render(<PrefsProvider initial={{ theme: "light", lens, lang }}>{el}</PrefsProvider>);

describe("/research", () => {
  const desk = BUILT, xs = desk.experiments;
  afterEach(() => vi.unstubAllGlobals());
  const offline = () => vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));

  it("every experiment in the register as a card: its question, the rule quoted with its source, what came out", () => {
    offline();
    ui(<Research />);
    expect(screen.getAllByRole("article")).toHaveLength(xs.length);
    for (const e of xs) {
      const card = screen.getByRole("article", { name: curly(e.question) });
      expect(within(card).getByText(curly(e.rule))).toBeTruthy();
      expect(within(card).getByText(e.rule_source)).toBeTruthy();
      expect(card.querySelector(".rs-came")!.textContent).toContain(curly(e.result).replaceAll("**", ""));
      expect(card.querySelector(".rs-came")!.textContent).not.toContain("**");
    }
    const when = Array.from(document.querySelectorAll(".rs-when")).map((el) => el.textContent);
    expect(when.filter((w) => /^Rule written \d+ \w{3} 2026, before the answer$/.test(w ?? ""))).toHaveLength(xs.length);
  });
  it("says which ideas are in CardioSense and which were left out, and shows both", () => {
    offline();
    ui(<Research />);
    const inside = xs.filter((e) => e.ships), out = xs.filter((e) => !e.ships);
    expect(out.length).toBeGreaterThanOrEqual(3);
    expect(document.body.textContent).toContain(`${inside.length} of the ${xs.length} here made it into CardioSense. The other ${out.length} were left out`);
    fireEvent.click(screen.getByRole("radio", { name: /^Decided against/ }));
    expect(screen.getAllByRole("article")).toHaveLength(out.length);
    fireEvent.click(screen.getByRole("radio", { name: /^In CardioSense/ }));
    for (const e of inside) expect(within(screen.getByRole("article", { name: curly(e.question) })).getByText("In CardioSense")).toBeTruthy();
  });
  it("waits for an answer: an experiment still running is not shown", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...desk, commit: "abc1234", experiments: [{ ...xs[0], status: "running" }, xs[1]] }))));
    ui(<Research />);
    await screen.findByText(/Live from the research log\./);
    expect(screen.getAllByRole("article")).toHaveLength(1);
  });
  it("stays up when the live register sends a figure that is not a number", async () => {
    const e = { ...xs[0], numbers: { "how many": { value: 12, from: "a.json", at: "n" }, "nothing moved": { value: true, from: "a.json", at: "same" } } };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...desk, commit: "abc1234", experiments: [e] }), { status: 200 })));
    ui(<Research />);
    await screen.findByText(/Live from the research log\./);
    expect(screen.getByText("how many")).toBeTruthy();
    expect(screen.queryByText("nothing moved")).toBeNull();
  });
  it("shows every figure as served, rounded, and leaves out one that did not resolve", () => {
    offline();
    const e = xs.find((x) => x.id === "twin-generative")!;
    const [label, f] = Object.entries(e.numbers!)[0];
    ui(<Research />);
    const card = screen.getByRole("article", { name: curly(e.question) });
    expect(f.value).toBeGreaterThan(0);
    expect(within(card).getByText(label).nextElementSibling?.firstChild?.textContent).toBe(percent(f.value!));
    // no figure is dropped: each is either a row or the bar on one
    for (const x of xs) {
      const all = Object.entries(x.numbers ?? {}).filter(([, g]) => typeof g.value === "number"), rows = figuresOf(x.numbers).map((r) => r.label);
      for (const [l, g] of all) expect(rows.includes(l) || g.bar_for!.every((j) => rows.includes(j)), `${x.id}: ${l}`).toBe(true);
    }
    expect([figure(0.8098), figure(1192), figure(0.00864), figure(0.95)]).toEqual(["0.81", "1,192", "0.0086", "0.95"]);
    cleanup();
    const broken = { ...desk, experiments: [{ ...e, numbers: { [label]: { value: null, missing: true } } }] };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(broken))));
    ui(<Research />);
    return waitFor(() => {
      expect(screen.getAllByRole("article")).toHaveLength(1);
      expect(screen.queryByText(label)).toBeNull();
      expect(screen.getByTestId("desk-source").textContent).toMatch(/^Live from the research log\./);
    });
  });
  it("says when it shows the build copy, and the game's loss is worked out from two served figures", () => {
    offline();
    ui(<Research />);
    expect(screen.getByTestId("desk-source").textContent).toMatch(/^From the copy of the research log kept with this page/);
    const n = xs.find((x) => x.id === "wander-training")!.numbers!;
    const lost = n["served model, clean recordings"].value! - n["wander-trained model, clean recordings"].value!;
    fireEvent.click(screen.getByRole("button", { name: "It was not" }));
    expect(document.body.textContent).toContain(`on clean recordings it lost ${figure(lost)}`);
  });
  it("writes a share as a percent and puts each bar with the figure it judges", () => {
    const share = { value: 0.8098, kind: "share" as const }, auc = { value: 0.9334, kind: "score" as const };
    expect(figuresOf({ a: share, auc })).toEqual([{ label: "a", text: "81%" }, { label: "auc", text: "0.93" }]);
    const bar = (...l: string[]) => ({ value: 0.95, kind: "share" as const, bar_for: l });
    expect(figuresOf({ a: share, b: share, "the bar": bar("a", "b") })).toEqual([{ label: "a", text: "81%", bar: "95%" }, { label: "b", text: "81%", bar: "95%" }]);
    // the figure it judges did not resolve: the bar is still shown, on its own
    expect(figuresOf({ a: { value: null, missing: true }, "the bar": bar("a") })).toEqual([{ label: "the bar", text: "95%" }]);
    expect(figuresOf({ a: { value: 0.8098 } })[0].text).toBe("0.81");   // an older server says no kind
    expect([1, 0, 0.0472, 0.9998, 0.0001].map(percent)).toEqual(["100%", "0%", "4.7%", "over 99.9%", "under 0.1%"]);
  });
  it("never prints the raw log, the paper plan or internal notes, even when the server sends them", async () => {
    const e = { ...xs[0], arm: "arm R is research only", findings_note: "to write", findings_heading: "## 1 Jan 2027: x" };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...desk, commit: "abc1234", findings: "## 1 Jan 2027: x\n\nraw notes", experiments: [e] }))));
    ui(<Research />);
    await screen.findByText(/Live from the research log\./);
    expect(document.body.textContent).not.toMatch(/raw notes|arm R|to write|paper 1|protocol, as pre-registered/i);
  });
});

describe("/data", () => {
  it("where the models learned, with PTB-XL's facts", () => {
    ui(<DataMap />);
    expect(screen.getByText(/21,799 ECGs from 18,869 people, recorded 1984 to 2001/)).toBeTruthy();
    expect(screen.getByRole("img", { name: /World map/ })).toBeTruthy();
  });
  it("every external test with its number, its drop on the same findings, and what must not be claimed", () => {
    const { container } = ui(<DataMap />, "clinician");
    const text = pageText(container);
    const tested = screen.getAllByRole("region", { name: "Where they were tested without retraining" })[0];
    expect(within(tested).getAllByRole("row")).toHaveLength(SITES.filter((s) => s.kind === "tested").length + 1);
    expect(text).toContain("0.875");
    for (const r of Object.values(fair.sites)) expect(text).toContain(`−${r.drop.auc.toFixed(3)}`);
    expect(text).not.toMatch(/\+0\.\d{3}/);   // no hospital did better than home on the same findings
    expect(screen.getByTestId("claim-acs").textContent).toContain("STEMI at 0.85 and NSTEMI at 0.62");
    const drops = Object.values(fair.sites).map((r) => -r.drop.auc);
    // the sources table: versions and licences from sources.ts, MIT-BIH's years from the beat classifier's card, the check date
    expect(inventedNumbers(text, external, ptbxl, IMAGE_DB, drops, SITES.map((_, i) => i + 1), SOURCES, [1975, 1979, 23, 2026])).toEqual([]);
  });
  it("every source with its licence, and says so where none is stated", () => {
    ui(<DataMap />);
    const t = screen.getByRole("region", { name: "Every source and its licence" });
    expect(within(t).getAllByRole("row")).toHaveLength(SOURCES.length + 1);
    for (const s of SOURCES) expect(within(t).getByRole("link", { name: s.name }).getAttribute("href")).toBe(s.url);
    expect(within(t).getAllByText("Not stated")).toHaveLength(SOURCES.filter((s) => !s.licence).length);
    expect(SITES.every((s) => s.kind !== "tested" || s.licence)).toBe(true);
  });
  it("Hinglish", () => {
    ui(<DataMap />, "me", "hinglish");
    expect(screen.getByText("In numbers ko kaise padhein")).toBeTruthy();
  });
});
