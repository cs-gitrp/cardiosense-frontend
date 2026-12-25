import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lang, Lens } from "@/lib/prefs/prefs";
import { fair } from "@/lib/cardiosense/hood/fair";
import external from "@/lib/cardiosense/hood/data/external.json";
import ptbxl from "@/lib/cardiosense/hood/data/ptbxl.json";
import { BUILT, entriesOf, figure } from "@/lib/cardiosense/hood/desk";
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
      const card = screen.getByRole("article", { name: e.question });
      expect(within(card).getByText(e.rule)).toBeTruthy();
      expect(within(card).getByText(e.rule_source)).toBeTruthy();
      expect(within(card).getByText(e.result)).toBeTruthy();
    }
    const when = Array.from(document.querySelectorAll(".rs-when")).map((el) => el.textContent);
    expect(when.filter((w) => /^Rule written \d+ \w{3} 2026, before the answer$/.test(w ?? ""))).toHaveLength(xs.length);
  });
  it("keeps failures, says how many, and says separately what is in the product", () => {
    offline();
    ui(<Research />);
    const no = xs.filter((e) => e.status === "failed" || e.status === "not_adopted").length;
    expect(no).toBeGreaterThanOrEqual(3);
    expect(document.body.textContent).toContain(`${no} of ${xs.length} did not work, and they stay here`);
    expect(screen.getAllByText("In the product")).toHaveLength(xs.filter((e) => e.ships === true).length);
    expect(screen.getAllByText("Not in the product")).toHaveLength(xs.filter((e) => e.ships === false).length);
    fireEvent.click(screen.getByRole("radio", { name: /^Did not work/ }));
    expect(screen.getAllByRole("article")).toHaveLength(no);
  });
  it("stays up when the live register sends a figure that is not a number", async () => {
    const e = { ...xs[0], numbers: { "how many": { value: 12, from: "a.json", at: "n" }, "nothing moved": { value: true, from: "a.json", at: "same" } } };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...desk, commit: "abc1234", experiments: [e] }), { status: 200 })));
    ui(<Research />);
    await screen.findByText(/Live from the research log at abc1234/);
    expect(screen.getByText("how many")).toBeTruthy();
    expect(screen.queryByText("nothing moved")).toBeNull();
  });
  it("shows every figure as served, rounded but never converted, and leaves out one that did not resolve", () => {
    offline();
    const e = xs.find((x) => x.id === "twin-generative")!;
    const [label, f] = Object.entries(e.numbers!)[0];
    ui(<Research />);
    const card = screen.getByRole("article", { name: e.question });
    expect(within(card).getByText(label).nextElementSibling?.textContent).toBe(figure(f.value!));
    expect([figure(0.8098), figure(1192), figure(0.00864), figure(0.95)]).toEqual(["0.81", "1,192", "0.0086", "0.95"]);
    cleanup();
    const broken = { ...desk, experiments: [{ ...e, numbers: { [label]: { value: null, missing: true } } }] };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(broken))));
    ui(<Research />);
    return waitFor(() => {
      expect(screen.getAllByRole("article")).toHaveLength(1);
      expect(screen.queryByText(label)).toBeNull();
      expect(screen.getByTestId("desk-source").textContent).toMatch(/^Live from the research log at /);
    });
  });
  it("says when it shows the build copy, and the game's loss is worked out from two served figures", () => {
    offline();
    ui(<Research />);
    expect(screen.getByTestId("desk-source").textContent).toMatch(/^From the copy made when this page was built/);
    const n = xs.find((x) => x.id === "wander-training")!.numbers!;
    const lost = n["served model, clean recordings"].value! - n["wander-trained model, clean recordings"].value!;
    fireEvent.click(screen.getByRole("button", { name: "It was not" }));
    expect(document.body.textContent).toContain(`on clean recordings it lost ${figure(lost)}`);
  });
  it("renders every log entry and the protocol", () => {
    offline();
    ui(<Research />);
    const log = screen.getByTestId("log");
    expect(log.querySelectorAll("details")).toHaveLength(entriesOf(desk).length + 1);
    expect(entriesOf(desk).length).toBe(desk.findings_entries);
    expect(log.textContent).toContain("Paper 1 pilot protocol");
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
    expect(screen.getByText("Hum kya daava nahi kar sakte")).toBeTruthy();
  });
});
