import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lang, Lens } from "@/lib/prefs/prefs";
import subgroups from "@/lib/cardiosense/hood/fixtures/subgroups.json";
import failuresFx from "@/lib/cardiosense/hood/fixtures/failures-afib.json";
import external from "@/lib/cardiosense/hood/data/external.json";
import criteria from "@/lib/cardiosense/hood/data/criteria.json";
import { inventedNumbers, pageText } from "@/lib/cardiosense/hood/testFacts";
import { SubgroupsSection } from "./Subgroups";
import { CriteriaSection, ExternalSection, GallerySection } from "./HoodSections";
import Gallery from "./[slug]/Gallery";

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
    for (const v of ["0.875", "0.934", "0.910", "0.913", "0.950"]) expect(text).toContain(v);
    expect(text).toContain("STEMI ranked at 0.85, NSTEMI at 0.62");
    expect(inventedNumbers(pageText(container), external)).toEqual([]);
  });
  it("each rule with sensitivity, PPV and intervals; care flags", () => {
    const { container } = ui(<CriteriaSection />, "clinician");
    const text = container.textContent!;
    expect(text).toContain("Complete right bundle branch block");
    expect(text).toContain("0.70 (0.58–0.82)");
    expect(screen.getAllByText("read with care").length).toBeGreaterThan(3);
    expect(inventedNumbers(pageText(container), criteria)).toEqual([]);
  });
  it("Me lens hides the statement codes and the fold 9 column", () => {
    ui(<CriteriaSection />, "me");
    expect(screen.queryByText("Fold 9 sens / PPV")).toBeNull();
  });
});

describe("failure gallery", () => {
  it("index: a link per finding, from the API", async () => {
    replies["/v1/failures"] = { status: 200, body: index };
    ui(<GallerySection />);
    expect(screen.getByRole("status")).toBeTruthy();
    const link = await screen.findByRole("link", { name: /Atrial fibrillation/ });
    expect(link.getAttribute("href")).toBe("/evidence/afib");
    expect(screen.getAllByRole("link")).toHaveLength(71);
  });
  it("index: offline", async () => {
    replies["/v1/failures"] = "offline";
    ui(<GallerySection />);
    expect(await screen.findByRole("alert")).toBeTruthy();
  });
  it("a finding: every list, counts, reasons, the trace button where a trace exists", async () => {
    replies["/v1/failures/AFIB"] = { status: 200, body: afib };
    const { container } = ui(<Gallery code="AFIB" />, "learner");
    expect(screen.getByRole("status")).toBeTruthy();
    const stats = await screen.findByTestId("gal-stats");
    const s = afib as unknown as { counts: Record<string, number>; positives: number };
    expect(stats.textContent).toContain(`${s.positives} labelled test ECGs: ${s.counts.missed} missed`);
    for (const h of ["Confident misses", "False alarms", "Can't tell, but it was there"]) expect(screen.getByRole("heading", { name: new RegExp(h) })).toBeTruthy();
    const buttons = screen.getAllByRole("button", { name: "Show the ECG" });
    expect(buttons.length).toBeGreaterThanOrEqual(3);
    expect(screen.getAllByText(/Traces are kept for the first cases/).length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Reasons, all cases" })).toBeTruthy();
    expect(inventedNumbers(pageText(container), afib)).toEqual([]);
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
