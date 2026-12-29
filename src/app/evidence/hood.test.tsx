import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lang, Lens } from "@/lib/prefs/prefs";
import subgroups from "@/lib/cardiosense/hood/fixtures/subgroups.json";
import failuresFx from "@/lib/cardiosense/hood/fixtures/failures-afib.json";
import { fair } from "@/lib/cardiosense/hood/fair";
import { modelTestFor } from "@/lib/cardiosense/findings/atlas";
import external from "@/lib/cardiosense/hood/data/external.json";
import criteria from "@/lib/cardiosense/hood/data/criteria.json";
import { inventedNumbers, pageText } from "@/lib/cardiosense/hood/testFacts";
import { SubgroupsSection } from "./Subgroups";
import { CriteriaSection, ExternalSection, GallerySection } from "./HoodSections";
import Gallery from "./[slug]/Gallery";
import type { FailureIndex, FailureSummary } from "@/lib/cardiosense/hood/api";
import type { ModelInfo } from "@/lib/cardiosense/types";
import { layoutPiles, pilesOf } from "./Field";
import { swarm } from "./Ladder";
import { readerFor } from "./Readers";

const { statement, codes, ...head } = failuresFx as unknown as { statement: Record<string, unknown>; codes: string[] } & Record<string, unknown>;
const afib = { ...head, ...statement };
const index = { ...head, statements: codes.map((c) => ({ code: c, name: c === "AFIB" ? "Atrial fibrillation" : c, positives: 1, no_test_positives: false, has_calls: true, counts: { missed: 1, false_alarms: 2, cant_tell_positives: 3 }, rates: {} })) };

type Reply = { status: number; body: unknown } | "pending" | "offline";
let replies: Record<string, Reply> = {};
beforeEach(() => {
  replies = {};
  vi.stubGlobal("fetch", vi.fn((url: string) => {
    const key = Object.keys(replies).find((k) => String(url).includes(k));
    const r = key ? replies[key] : { status: 404, body: { error: "No such thing." } };
    if (r === "pending") return new Promise(() => {});
    if (r === "offline") return Promise.reject(new TypeError("Failed to fetch"));
    return Promise.resolve(new Response(JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json" } }));
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ui = (el: React.ReactElement, lens: Lens = "me", lang: Lang = "en") =>
  render(<PrefsProvider initial={{ theme: "light", lens, lang }}>{el}</PrefsProvider>);

describe("evidence by sex and age", () => {
  it("loading, then the women vs men difference stated plainly from the file", async () => {
    replies["/v1/evidence/subgroups"] = { status: 200, body: subgroups };
    ui(<SubgroupsSection />);
    expect(screen.getByRole("status")).toBeTruthy();
    const box = await screen.findByTestId("women-men");
    expect(box.textContent).toContain("0.938 against 0.950");
    expect(box.textContent).toContain("−0.012 (95% CI −0.021 to −0.004)");
    expect(box.textContent).toContain("same 34 findings");
  });
  it("every group with its n, intervals and too-few flags", async () => {
    replies["/v1/evidence/subgroups"] = { status: 200, body: subgroups };
    const { container } = ui(<SubgroupsSection />, "clinician");
    await screen.findByTestId("women-men");
    const text = container.textContent!;
    expect(text).toContain("1,066");
    expect(text).toContain("0.949 (0.944–0.953)");
    fireEvent.click(screen.getByRole("button", { name: /Show all \d+ findings/ }));
    expect(screen.getAllByText(/too few examples/).length).toBeGreaterThan(10);
    expect(text).toMatch(/sens 0\.73 · spec 0\.98/); // 1AVB at its cut-off, clinician only
    fireEvent.click(screen.getByRole("radio", { name: "Age" }));
    expect(screen.getAllByRole("columnheader", { name: "75 and over" }).length).toBeGreaterThan(0);
    expect(inventedNumbers(pageText(container), subgroups)).toEqual([]);
  });
  it("search narrows the findings and says when nothing matches", async () => {
    replies["/v1/evidence/subgroups"] = { status: 200, body: subgroups };
    ui(<SubgroupsSection />, "learner");
    await screen.findByTestId("women-men");
    fireEvent.change(screen.getByPlaceholderText("Find a finding"), { target: { value: "zzz" } });
    expect(screen.getByText(/No finding matches/)).toBeTruthy();
  });
  it("an error with a retry", async () => {
    replies["/v1/evidence/subgroups"] = { status: 503, body: { error: "The evidence data is not available on this server." } };
    ui(<SubgroupsSection />);
    expect(await screen.findByRole("alert")).toBeTruthy();
  });
  it("Hinglish", async () => {
    replies["/v1/evidence/subgroups"] = { status: 200, body: subgroups };
    ui(<SubgroupsSection />, "me", "hinglish");
    const box = await screen.findByTestId("women-men");
    expect(box.textContent).toContain("auraton ke ECG");
    expect(box.textContent).toContain("0.938 vs 0.950");
  });
});

describe("external hospitals and the textbook criteria (snapshots)", () => {
  it("every hospital with its number; heart attacks not claimed", () => {
    const { container } = ui(<ExternalSection />);
    const text = container.textContent!;
    const rows = Object.entries(fair.sites);
    expect(rows).toHaveLength(5);
    for (const [, r] of rows) for (const v of [r.there.auc, r.home.auc]) expect(text).toContain(v.toFixed(3));
    expect(text).toContain("STEMI ranked at 0.85, NSTEMI at 0.62");
    const drops = Array.from(container.querySelectorAll(".ex-drop b")).map((b) => Number(b.textContent));
    expect(drops).toEqual([...drops].sort((x, y) => y - x));            // the biggest drop first
    expect(text).not.toContain(external.ptbxl_fold10.macro_auc.toFixed(3));   // home over all 71 findings is not what a hospital is set beside
  });
  it("home is always averaged over exactly the findings scored at that hospital", () => {
    const served = external.served as unknown as Record<string, { statements: Record<string, { auc: number }> }>;
    for (const [k, r] of Object.entries(fair.sites)) {
      expect([...r.findings].sort()).toEqual(Object.keys(served[k].statements).sort());
      const home = r.findings.reduce((n, c) => n + modelTestFor(c)!.auc, 0) / r.findings.length;
      expect(Math.abs(home - r.home.auc)).toBeLessThan(0.002);          // the same score the findings' own pages carry
      expect(Math.abs(r.home.auc - r.there.auc - r.drop.auc)).toBeLessThan(2e-5);
      for (const v of [r.home, r.there, r.drop]) { expect(v.ci95[0]).toBeLessThan(v.auc); expect(v.ci95[1]).toBeGreaterThan(v.auc); }
      for (const v of [r.home, r.there]) expect(v.ci95[0]).toBeGreaterThan(0.8);   // nothing may fall off the drawn scale
    }
  });
  it("each rule with sensitivity, PPV and intervals; care flags", () => {
    const { container } = ui(<CriteriaSection />, "clinician");
    const text = container.textContent!;
    expect(text).toContain("Complete right bundle branch block");
    expect(text).toContain("0.70 (0.58–0.82)");
    fireEvent.click(screen.getByRole("button", { name: /Show all \d+ rules/ }));
    expect(screen.getAllByText("read with care").length).toBeGreaterThan(3);
    expect(inventedNumbers(pageText(container), criteria)).toEqual([]);
  });
  it("Me lens hides the statement codes and the fold 9 column", () => {
    ui(<CriteriaSection />, "me");
    expect(screen.queryByText("Fold 9 sens / PPV")).toBeNull();
  });
});

describe("failure gallery", () => {
  it("index: a link per finding, from the API", () => {
    const { unmount } = ui(<GallerySection index={null} />);
    expect(screen.getByRole("status")).toBeTruthy();
    unmount();
    ui(<GallerySection index={index as unknown as FailureIndex} />);
    expect(screen.getByRole("link", { name: /Atrial fibrillation/ }).getAttribute("href")).toBe("/evidence/afib");
    expect(screen.getAllByRole("link")).toHaveLength(71);
  });
  it("index: offline", () => {
    ui(<GallerySection index={null} failed={new TypeError("Failed to fetch")} />);
    expect(screen.getByRole("alert")).toBeTruthy();
  });
  it("a finding: every list, counts, reasons, the trace button where a trace exists", async () => {
    replies["/v1/failures/AFIB"] = { status: 200, body: afib };
    const { container } = ui(<Gallery code="AFIB" />, "learner");
    expect(screen.getByRole("status")).toBeTruthy();
    const stats = await screen.findByTestId("gal-stats");
    const s = afib as unknown as { counts: Record<string, number>; positives: number };
    expect(stats.textContent).toContain(`${s.positives} labelled test ECGs: ${s.counts.missed} missed`);
    for (const h of ["Confident misses", "False alarms", "Can’t tell, but it was there"]) expect(screen.getByRole("heading", { name: new RegExp(h) })).toBeTruthy();
    const buttons = screen.getAllByRole("button", { name: "Show the ECG" });
    expect(buttons.length).toBeGreaterThanOrEqual(3);
    expect(screen.getAllByText(/The first cases of each list open their ECG/).length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Reasons, all cases" })).toBeTruthy();
    expect(inventedNumbers(pageText(container), afib)).toEqual([]);
  });
  it("narrows the cases shown by sex and age, and says the counts are still for everyone", async () => {
    replies["/v1/failures/AFIB"] = { status: 200, body: afib };
    ui(<Gallery code="AFIB" />);
    await screen.findByTestId("gal-stats");
    expect(screen.getByText(/Narrows the 20 cases shown below; the counts are always for everyone/)).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Women" }));
    expect(screen.getByText("8 of the 20 cases shown below match. The counts are still for everyone.")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "80 and over" }));
    expect(screen.getByText(/^2 of the 20 cases/)).toBeTruthy();
    expect(screen.getByText("None of the 6 shown here match the filter above.")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Everyone" }));
    fireEvent.click(screen.getByRole("radio", { name: "Under 40" }));
    expect(screen.getByText(/^1 of the 20 cases/)).toBeTruthy();
  });

  it("opening a trace loads it from public/failures", async () => {
    replies["/v1/failures/AFIB"] = { status: 200, body: afib };
    replies["/failures/afib/"] = { status: 200, body: { ecg: { fs: 100, leads: ["I"], signal: [[0], [0.1]] } } };
    ui(<Gallery code="AFIB" />);
    await screen.findByTestId("gal-stats");
    fireEvent.click(screen.getAllByRole("button", { name: "Show the ECG" })[0]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Hide the ECG" })).toBeTruthy());
    const calls = (fetch as unknown as { mock: { calls: string[][] } }).mock.calls.map((c) => String(c[0]));
    expect(calls.some((u) => /^\/failures\/afib\/\d+\.json$/.test(u))).toBe(true);
  });
  it("a finding without test positives says so", async () => {
    replies["/v1/failures/AFIB"] = { status: 200, body: { ...afib, no_test_positives: true, positives: 0, counts: { missed: 0, false_alarms: 0, cant_tell_positives: 0 } } };
    ui(<Gallery code="AFIB" />);
    expect(await screen.findByText(/no examples in the test set/)).toBeTruthy();
  });
  it("an empty list says none", async () => {
    replies["/v1/failures/AFIB"] = { status: 200, body: { ...afib, cases: { ...(afib as unknown as { cases: object }).cases, false_alarms: [] }, counts: { ...(afib as unknown as { counts: object }).counts, false_alarms: 0 } } };
    ui(<Gallery code="AFIB" />);
    await screen.findByTestId("gal-stats");
    const sec = screen.getByRole("heading", { name: /False alarms/ }).closest("section")!;
    expect(within(sec).getByText("None in the test set.")).toBeTruthy();
  });
  it("error, and Hinglish", async () => {
    replies["/v1/failures/AFIB"] = { status: 500, body: { error: "boom" } };
    ui(<Gallery code="AFIB" />, "me", "hinglish");
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("mein humne kahan galti ki");
  });
});

describe("the field, the ladder and the relay", () => {
  const one = (positives: number, missed: number, alarms: number, cant: number) => ({ positives, counts: { missed, false_alarms: alarms, cant_tell_positives: cant } }) as FailureSummary;
  it("five piles that always add up to every test ECG", () => {
    const p = pilesOf(one(152, 19, 6, 2), 2198);
    expect(p).toEqual({ caught: 131, cant: 2, missed: 19, alarm: 6, rest: 2040 });
    expect(Object.values(p).reduce((a, b) => a + b, 0)).toBe(2198);
  });
  it("piles fit any stage without touching", () => {
    for (const [w, h] of [[1300, 560], [900, 430], [760, 420], [350, 560], [320, 560]]) for (const p of [pilesOf(one(152, 19, 6, 2), 2198), pilesOf(one(963, 80, 60, 300), 2198), pilesOf(one(1, 0, 0, 0), 2198)]) {
      const { at } = layoutPiles(p, w, h), ds = Object.values(at);
      for (const a of ds) { expect(a.x - a.r).toBeGreaterThanOrEqual(-1); expect(a.x + a.r).toBeLessThanOrEqual(w + 1); expect(a.y - a.r).toBeGreaterThanOrEqual(-1); expect(a.y + a.r).toBeLessThanOrEqual(h + 1); }
      ds.forEach((a, i) => ds.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y) + 1).toBeGreaterThanOrEqual(a.r + b.r)));
    }
  });
  it("dots in the swarm never overlap", () => expect(swarm([1, 1.2, 5, 1.1], 1)).toEqual([0, 2, 0, 1]));
  it("the reader the server would pick", () => {
    const m = (name: string, role: string, missing: boolean, replaces?: string) => ({ name, role, input: { accepts_missing: missing }, route: replaces ? { replaces } : null }) as unknown as ModelInfo;
    const all = [m("full", "primary", false), m("light", "extra", false), m("partial", "missing leads", true), m("full-w", "routed", false, "full"), m("light-w", "routed", false, "light")];
    const pick = (leads: boolean, long: boolean, wander: boolean) => readerFor(all, { leads, long, wander })?.name;
    expect([pick(true, true, false), pick(true, false, false), pick(false, true, true), pick(true, true, true), pick(true, false, true)]).toEqual(["full", "light", "partial", "full-w", "light-w"]);
  });
});
