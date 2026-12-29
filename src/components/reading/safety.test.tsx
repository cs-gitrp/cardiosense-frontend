import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import norm from "@/lib/cardiosense/fixtures/norm.json";
import crbbb from "@/lib/cardiosense/fixtures/crbbb_criteria.json";
import cases from "@/lib/cardiosense/fixtures/safety.json";
import { answerOf } from "@/lib/cardiosense/answer";
import { explain } from "@/lib/cardiosense/explain";
import type { Analysis } from "@/lib/cardiosense/types";
import { digest } from "@/components/keep/beats";
import { summarize } from "@/lib/keep/store";
import { sendBatches } from "@/lib/watch/importer";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lang, Lens } from "@/lib/prefs/prefs";
import { ReadingView } from "./ReadingView";
import { Opening } from "./Opening";
import { SayWhose, WhoseHeart, readAge } from "./WhoseHeart";
import { Uploader } from "./Uploader";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
/** Real answers from the API (test recordings made to trigger each rule), on the normal demo's trace. */
const real = (k: keyof typeof cases) => ({ ...norm, ...cases[k], council: null }) as unknown as Analysis;
const ui = (el: React.ReactElement, lens: Lens = "me", lang: Lang = "en") => render(<PrefsProvider initial={{ theme: "light", lens, lang }}>{el}</PrefsProvider>);
const h1 = () => screen.getByRole("heading", { level: 1 }).textContent;

describe("a serious finding it can't settle", () => {
  it("is the headline, by name, never under a calm one", () => {
    ui(<Opening a={real("two")} title="A recording" />);
    expect(h1()).toBe("Two things here need a doctor's eye.");
    const names = within(screen.getByTestId("unsettled")).getAllByRole("listitem").map((x) => x.textContent);
    expect(names).toEqual(["Anteroseptal myocardial infarctioncan\u2019t tell", "Inferior myocardial infarctioncan\u2019t tell"]);
    expect(screen.getByText(/this recording alone can't settle it/)).toBeTruthy();
    expect(screen.queryByText(/Nothing stood out|Normal ECG/)).toBeNull();
  });
  it("one is said as one, and the clinician sees its numbers", () => {
    ui(<Opening a={real("one")} title="A recording" />, "clinician");
    expect(h1()).toBe("One thing here needs a doctor's eye.");
    expect(screen.getByTestId("unsettled").textContent).toMatch(/Atrial fibrillation\d+\.\d%, cut-off \d+\.\d%/);
  });
  it("says it in Hinglish from the server's own words", () => {
    ui(<Opening a={real("two")} title="A recording" />, "me", "hinglish");
    expect(screen.getByText(/purane ECG se milaakar/)).toBeTruthy();
  });
  it("never displaces a serious finding that earned 'likely'", () => {
    const a = { ...(crbbb as unknown as Analysis), safety: cases.two.safety } as unknown as Analysis;
    const serious = { ...a, diagnosis: { ...a.diagnosis, statements: a.diagnosis.statements.map((s) => (s.code === "AFIB" ? { ...s, call: "likely" as const, in_testing: { word: "likely" as const, right: 9, calls: 10, share: 0.9, ci95: null } } : s)) } };
    expect(answerOf(serious.diagnosis, serious.safety).kind).toBe("likely");
  });
  it("goes with the reading into My heart, even when only its summary can be opened", () => {
    expect(digest(real("two"), 2).head).toMatch(/doctor's eye/);
    expect(summarize(real("two")).unsettled).toEqual(["Anteroseptal myocardial infarction", "Inferior myocardial infarction"]);
    expect("unsettled" in summarize(norm as unknown as Analysis)).toBe(false);
  });
});

describe("version 2 of the rules", () => {
  const serious = (extra: object) => ({ ...(crbbb as unknown as Analysis), diagnosis: { ...(crbbb as unknown as Analysis).diagnosis, statements: [{ code: "AFIB", name: "Atrial fibrillation", probability: 0.97, call: "likely", threshold: 0.4, flagged: true, test_auc: 0.98, in_testing: { word: "likely", right: 131, calls: 137, share: 0.956, ci95: null } }] }, ...extra }) as unknown as Analysis;
  it("a serious finding it is sure of leads, and the one it can't settle is still said under it", () => {
    ui(<Opening a={serious({ safety: cases.two.safety })} title="A recording" />);
    expect(h1()).toBe("Atrial fibrillation");
    expect(screen.getByText(/And something it can/)).toBeTruthy();
    expect(screen.getByTestId("unsettled").textContent).toMatch(/Inferior myocardial infarction/);
  });
  it("a number the rules doubt is said in their sentence and printed nowhere else", () => {
    const see_today = [{ code: "SLOW", en: "The heart may have been beating only 20 times a minute.", value: 20, sure: false }];
    const a = { ...norm, measurements: { ...norm.measurements, heart_rate_bpm: 20 }, safety: { see_today } } as unknown as Analysis;
    ui(<ReadingView analysis={a} title="slow.csv" />);
    expect(screen.getByTestId("today").textContent).toMatch(/only 20 times/);
    expect(document.querySelector(".rd-bpm")).toBeNull();
    expect(document.querySelector('[data-k="hr"]')?.textContent ?? "").not.toMatch(/20/);
    expect(summarize(a).hr).toBeNull();
  });
  it("a child's rate rule still speaks", () => {
    ui(<Opening a={{ ...real("child"), safety: { ...cases.child.safety, see_today: cases.fast.safety.see_today } } as unknown as Analysis} title="kid.csv" />);
    expect(h1()).toBe("CardioSense reads adults' hearts.");
    expect(screen.getByTestId("today").textContent).toMatch(/150 times a minute/);
  });
  it("a rate that couldn't be measured tells you how to count it, calmly", () => {
    const unchecked = { rate: true, qt: true, says: { en: "The heart rate could not be measured here. Count your pulse for a full minute." }, source: { name: "RCP", url: "https://www.rcp.ac.uk/x" } };
    ui(<Opening a={{ ...norm, safety: { unchecked } } as unknown as Analysis} title="A recording" />);
    expect(screen.getByTestId("count-pulse").textContent).toMatch(/Count your pulse/);
    cleanup();
    ui(<Opening a={{ ...norm, safety: { unchecked: { rate: false, qt: true, says: null } } } as unknown as Analysis} title="A recording" />);
    expect(screen.queryByTestId("count-pulse")).toBeNull();
  });
  it("a watch upload's one list is shared out to its strips", async () => {
    const got: { strips: { file: string; today?: unknown[] }[] }[] = [];
    const res = { strips: [{ file: "a.csv" }, { file: "b.csv" }], errors: [], safety: { see_today: [{ code: "FAST", en: "Fast.", strip: 1 }] } };
    await sendBatches([[{ name: "a.csv", file: new File(["1"], "a.csv") } as never]], async () => res as never, (_, r) => { got.push(r as never); });
    expect(got[0].strips.map((s) => s.today?.length ?? 0)).toEqual([0, 1]);
  });
});

describe("a measurement that needs a doctor today", () => {
  it("is the headline over a calm reading, with the limit's source", () => {
    ui(<Opening a={{ ...norm, safety: cases.fast.safety } as unknown as Analysis} title="A recording" />);
    expect(h1()).toBe("Show this to a doctor today.");
    const t = screen.getByTestId("today");
    expect(t.textContent).toMatch(/beating 150 times a minute/);
    expect(within(t).getByRole("link").getAttribute("href")).toMatch(/^https:\/\/www\.rcp\.ac\.uk\//);
    expect(screen.queryByText(/Normal ECG/)).toBeNull();
  });
  it("stands above the headline when a serious finding or an unsettled one leads", () => {
    const a = { ...real("two"), safety: { ...cases.two.safety, see_today: cases.fast.safety.see_today } } as unknown as Analysis;
    ui(<Opening a={a} title="A recording" />);
    expect(h1()).toMatch(/doctor's eye/);
    expect(screen.getByTestId("today").compareDocumentPosition(screen.getByRole("heading", { level: 1 })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText("See a doctor today")).toBeTruthy();
  });
  it("is never drawn from a refused recording, whose numbers mean nothing", () => {
    const a = { ...real("fast"), diagnosis: { status: "refused", reason: "The signal quality is too poor.", statements: [] } } as unknown as Analysis;
    ui(<Opening a={a} title="A recording" />);
    expect(screen.queryByTestId("today")).toBeNull();
  });
});

describe("a child's ECG", () => {
  it("says who CardioSense reads, and shows the trace without adult numbers or retake tips", () => {
    ui(<ReadingView analysis={real("child")} title="kid.csv" />);
    expect(h1()).toBe("CardioSense reads adults' hearts.");
    expect(screen.getAllByText(/someone aged 9/)).toHaveLength(1);
    expect(screen.getByText(/Nothing was read from it/)).toBeTruthy();
    expect(screen.queryByText(/couldn't read this one|Not enough to go on/i)).toBeNull();
    expect(document.querySelector(".rd-heart, .rd-nums, #findings, #doctor")).toBeNull();
    expect(explain(real("child")).some((p) => p.kind === "other")).toBe(false);
    expect(screen.getByTestId("now")).toBeTruthy();
  });
});

describe("older and strange readings", () => {
  it.each([["none", undefined], ["null", null], ["odd", { see_today: "x", unsettled: { findings: [null, 3] } }], ["half", { unsettled: null, see_today: [{}] }]])("safety %s: the page is as it was", (_, safety) => {
    ui(<Opening a={{ ...norm, safety } as unknown as Analysis} title="A recording" />);
    expect(h1()).toBe("Normal ECG");
    expect(screen.queryByTestId("today")).toBeNull();
  });
  it("a source that isn't a web page is never a link", () => {
    const a = { ...real("fast"), safety: { see_today: [{ code: "FAST", en: "The heart was fast.", source: { name: "x", url: "javascript:alert(1)" } }] } } as unknown as Analysis;
    ui(<Opening a={a} title="A recording" />);
    expect(within(screen.getByTestId("today")).queryByRole("link")).toBeNull();
  });
});

describe("whose heart it is", () => {
  it("can be said after the reading too, and reads the same recording again", () => {
    const again = vi.fn();
    ui(<SayWhose onAgain={again} />);
    fireEvent.click(screen.getByRole("button", { name: "Say whose" }));
    const go = screen.getByRole("button", { name: "Read it again" }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/^Age/), { target: { value: "8" } });
    fireEvent.click(go);
    expect(again).toHaveBeenCalledWith({ age: 8, sex: null });
  });
  it("reads an age as people type it, and turns the rest down", () => {
    expect([readAge(""), readAge(" 58 "), readAge("0,5"), readAge("0")].map((x) => x.years)).toEqual([null, 58, 0.5, 0]);
    expect(["abc", "-3", "130", "5 yrs"].map((v) => readAge(v).bad)).toEqual([true, true, true, true]);
  });
  it("is optional, says it isn't kept, and goes with the file", () => {
    const sent = vi.fn();
    ui(<Uploader busy={false} onSubmit={sent} />);
    expect(screen.queryByText("Whose heart is it?")).toBeNull();
    fireEvent.change(screen.getByLabelText("Choose ECG files"), { target: { files: [new File(["1"], "a.csv")] } });
    expect(screen.getByText(/our server keeps neither/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Read this ECG" }));
    expect(sent.mock.calls[0][0].who).toEqual({ age: null, sex: null });
    fireEvent.change(screen.getByLabelText(/^Age/), { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: "Female" }));
    fireEvent.click(screen.getByRole("button", { name: "Read this ECG" }));
    expect(sent.mock.calls[1][0].who).toEqual({ age: 9, sex: "female" });
    fireEvent.change(screen.getByLabelText(/^Age/), { target: { value: "abc" } });
    expect((screen.getByRole("button", { name: "Read this ECG" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("alert").textContent).toMatch(/0 to 120/);
  });
  it("sex can be taken back", () => {
    const on = vi.fn();
    ui(<WhoseHeart age="" sex="male" bad={false} onAge={() => {}} onSex={on} />);
    fireEvent.click(screen.getByRole("button", { name: "Male" }));
    expect(on).toHaveBeenCalledWith(null);
  });
  it("a file without units opens that choice and waits for it", () => {
    const sent = vi.fn();
    ui(<Uploader busy={false} onSubmit={sent} askUnits rateMessage="The file does not say its units." />);
    fireEvent.change(screen.getByLabelText("Choose ECG files"), { target: { files: [new File(["1"], "a.csv")] } });
    const go = screen.getByRole("button", { name: "Read this ECG" }) as HTMLButtonElement;
    expect(screen.getByText("The file does not say its units.")).toBeTruthy();
    expect(go.disabled).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: /mV/ }));
    fireEvent.click(go);
    expect(sent.mock.calls[0][0].units).toBe("mV");
  });
});
