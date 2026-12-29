import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import norm from "@/lib/cardiosense/fixtures/norm.json";
import refused from "@/lib/cardiosense/fixtures/refused.json";
import type { Analysis } from "@/lib/cardiosense/types";
import { memoryBackend } from "@/lib/keep/backend";
import { setKeepStore } from "@/lib/keep/client";
import { KeepStore } from "@/lib/keep/store";
import type { ReadingMeta } from "@/lib/keep/types";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lang, Lens } from "@/lib/prefs/prefs";
import { gapText } from "./ago";
import { cutTrace } from "./beats";
import { CompareView } from "./CompareView";
import { PrintSheet } from "./PrintSheet";
import cases from "@/lib/cardiosense/fixtures/safety.json";
import { SaveToKeep } from "./SaveToKeep";
import { SymptomEditor } from "./Symptoms";
import { LifeStrip } from "./LifeStrip";

const params = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/my-heart",
  useSearchParams: () => params,
}));

function renderIn(lens: Lens, ui: React.ReactElement, lang: Lang = "en") {
  return render(<PrefsProvider initial={{ theme: "light", lens, lang }}>{ui}</PrefsProvider>);
}
const clone = (x: unknown) => JSON.parse(JSON.stringify(x)) as Analysis;
let store: KeepStore;

beforeEach(() => {
  store = new KeepStore(memoryBackend());
  setKeepStore(store);
});
afterEach(() => {
  cleanup();
  setKeepStore(null);
});

async function saved(a: Analysis = clone(norm), extra: Partial<ReadingMeta> = {}) {
  const [me] = await store.profiles();
  const m = await store.save({ analysis: a, title: "Normal ECG", source: { kind: "demo", name: "x" }, profileId: me.id });
  return { meta: { ...m, ...extra }, analysis: a };
}

describe("symptom notes: emergency first", () => {
  it("shows 112 help above everything else as soon as chest pain or fainting is tapped", async () => {
    const onSave = vi.fn(async () => undefined);
    renderIn("me", <SymptomEditor note={null} onSave={onSave} />);
    expect(screen.queryByTestId("emergency")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Palpitations" }));
    expect(screen.queryByTestId("emergency")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Chest pain" }));
    const help = screen.getByTestId("emergency");
    expect(help.getAttribute("role")).toBe("alert");
    expect(within(help).getByRole("link", { name: /Call 112/ }).getAttribute("href")).toBe("tel:112");
    // first in the editor: before the heading and the tags
    const box = help.parentElement!;
    expect(box.firstElementChild).toBe(help);
    expect(onSave).toHaveBeenLastCalledWith(["palpitations", "chestPain"], "");
    fireEvent.click(screen.getByRole("button", { name: "Chest pain" }));
    expect(screen.queryByTestId("emergency")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Fainting" }));
    expect(screen.getByTestId("emergency")).toBeTruthy();
  });

  it("shows 112 help while chest pain is being typed, before anything is saved", () => {
    const onSave = vi.fn(async () => undefined);
    renderIn("me", <SymptomEditor note={null} onSave={onSave} emergencyAtStart={false} />);
    const note = screen.getByLabelText(/Anything else/);
    fireEvent.change(note, { target: { value: "after climbing stairs" } });
    expect(screen.queryByTestId("emergency")).toBeNull();
    fireEvent.change(note, { target: { value: "pain in my chest after climbing stairs" } });
    expect(screen.getByTestId("emergency")).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.change(note, { target: { value: "no chest pain" } });
    expect(screen.queryByTestId("emergency")).toBeNull();
  });

  it("speaks Hinglish, with 112 kept as it is", () => {
    renderIn("me", <SymptomEditor note={{ tags: ["fainting"], text: "", updatedAt: "2026-12-01T00:00:00Z" }} onSave={async () => undefined} />, "hinglish");
    expect(screen.getByRole("button", { name: /Behoshi/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/abhi 112 par call karein/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /112 par call karein/ })).toBeTruthy();
  });
});

describe("save to My heart", () => {
  it("saves to a new person, then takes a symptom note", async () => {
    renderIn("me", <SaveToKeep analysis={clone(norm)} title="Normal ECG" source={{ kind: "demo", name: "ptbxl00057_norm" }} />);
    fireEvent.click(screen.getByRole("button", { name: /Save to My heart/ }));
    await screen.findByRole("radio", { name: /Me/ });
    fireEvent.click(screen.getByRole("button", { name: /Add a person/ }));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Papa" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    const papa = await screen.findByRole("radio", { name: /Papa/ });
    expect(papa.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Save to Papa" }));
    await screen.findByRole("dialog", { name: "Saved to Papa's timeline." });
    fireEvent.click(screen.getByRole("button", { name: "Dizziness" }));
    await waitFor(async () => expect((await store.readings())[0].note?.tags).toEqual(["dizziness"]));
    const [r] = await store.readings();
    expect((await store.profiles()).find((p) => p.id === r.profileId)?.name).toBe("Papa");
    expect(r.source).toEqual({ kind: "demo", name: "ptbxl00057_norm" });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByRole("link", { name: /Saved to My heart/ }).getAttribute("href")).toBe(`/my-heart/r/${r.id}`);
  });

  it("refuses a duplicate name in words", async () => {
    renderIn("me", <SaveToKeep analysis={clone(norm)} title="x" source={{ kind: "upload", name: "x.csv" }} />);
    fireEvent.click(screen.getByRole("button", { name: /Save to My heart/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Add a person/ }));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "me" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByText("There is already someone with that name.")).toBeTruthy();
  });
});

describe("a reading on the strip, by lens", () => {
  it("Me shows the answer and the heart rate; Clinician adds QRS, QTc and the model", async () => {
    const { meta } = await saved(clone(norm));
    const note = { tags: ["chestPain" as const], text: "on stairs", updatedAt: "2026-12-01T00:00:00Z" };
    const strip = () => <LifeStrip name="Me" readings={[{ ...meta, note }]} onDelete={() => {}} />;
    renderIn("me", strip());
    // the same headline /read opens with, and its other likely finding counted under it
    const open = await screen.findByRole("link", { name: "Normal ECG" });
    expect(open.getAttribute("href")).toBe(`/my-heart/r/${meta.id}`);
    expect(screen.getByText("1 more likely")).toBeTruthy();
    expect(screen.getByText("Heart rate 65 bpm")).toBeTruthy();
    expect(screen.getByText("Chest pain")).toBeTruthy();
    expect(screen.getByText("on stairs")).toBeTruthy();
    expect(screen.queryByText(/QRS/)).toBeNull();
    cleanup();
    renderIn("clinician", strip());
    expect(await screen.findByText(/QRS 87 ms · QTc/)).toBeTruthy();
    expect(screen.getByText(/1\.1\.0/)).toBeTruthy();
    cleanup();
    renderIn("me", strip(), "hinglish");
    expect(screen.getByText("Seene mein dard")).toBeTruthy();
    expect(screen.getByText(/Save hua/)).toBeTruthy();
  });

  it("measures the gap between two dated readings and opens their comparison; an undated one claims no gap", async () => {
    const [me] = await store.profiles();
    const save = (recordedAt: string | null) => store.save({ analysis: clone(norm), title: "ECG", source: { kind: "upload", name: "x" }, profileId: me.id, recordedAt });
    const a = await save("2026-01-10"), b = await save("2026-05-10"), c = await save(null);
    renderIn("me", <LifeStrip name="Me" readings={[c, b, a]} />);
    const gap = screen.getByRole("link", { name: /^4 months\. Compare/ });
    expect(gap.getAttribute("href")).toBe(`/my-heart/compare?a=${a.id}&b=${b.id}`);
    expect(screen.getByRole("link", { name: /^No date\. Compare/ })).toBeTruthy();
  });

  it("says a gap in plain words", () => {
    const t = (k: string, s?: Record<string, string | number>) => `${k.split(".").pop()}${s ? `:${s.n}` : ""}`;
    const day = 86_400_000;
    expect([0, 1, 13, 21, 120, 365, 500].map((d) => gapText(t as never, d * day))).toEqual(["sameDay", "day", "days:13", "weeks:3", "months:4", "year", "year months:4"]);
  });

  it("cuts a trace at true proportions: 25 mm a second, 10 mm a millivolt", () => {
    const signal = Array.from({ length: 200 }, (_, i) => [i === 100 ? 1 : 0]);   // one second, a 1 mV spike in the middle
    const cut = cutTrace({ display: { fs: 200, units: "mV", leads: ["II"], signal } }, 2)!;
    expect(cut.widthMm).toBeCloseTo(24.9, 1);
    expect(Math.min(...cut.points.map((p) => p[1]))).toBe(-10);
    expect(cut.half).toBe(false);
  });
});

describe("compare", () => {
  const meta = (id: string, date: string) => ({ id, profileId: "p", title: id, source: { kind: "import" as const }, savedAt: `${date}T10:00:00Z`, recordedAt: date, summary: { status: "ok" as const, model: null, likely: [], cantTell: 0, hr: null, qrs: null, qtc: null, seconds: 10, leads: 12 }, note: null, bytes: 1 });

  it("says plainly when nothing important changed", () => {
    renderIn("me", <CompareView earlier={{ meta: meta("a", "2025-01-01"), analysis: clone(norm) }} later={{ meta: meta("b", "2026-01-01"), analysis: clone(norm) }} />);
    expect(screen.getByText("Nothing important changed")).toBeTruthy();
    expect(screen.getAllByText("No clear change").length).toBeGreaterThan(0);
  });

  it("shows a called change with an arrow, and the threshold reasoning in the Clinician lens", () => {
    const b = clone(norm);
    b.measurements.heart_rate_bpm = 110;
    const sb = b.diagnosis.statements.find((s) => s.code === "STACH")!;
    sb.call = "likely";
    sb.probability = 0.9;
    renderIn("clinician", <CompareView earlier={{ meta: meta("a", "2025-01-01"), analysis: clone(norm) }} later={{ meta: meta("b", "2026-01-01"), analysis: b }} />);
    expect(screen.getByText("Something changed")).toBeTruthy();
    expect(screen.getByText("Higher by 45 bpm")).toBeTruthy();
    const appeared = screen.getByText("Appeared").parentElement!;
    expect(within(appeared).getByText("Sinus tachycardia")).toBeTruthy();
    expect(screen.getByText(/a change is called only at 10 bpm or more/)).toBeTruthy();
    expect(screen.getByText(/√\(a² \+ b²\)/)).toBeTruthy();
  });

  it("does not compare findings with an unread reading, and says so in Hinglish", () => {
    renderIn("me", <CompareView earlier={{ meta: meta("a", "2025-01-01"), analysis: clone(norm) }} later={{ meta: meta("b", "2026-01-01"), analysis: clone(refused) }} />, "hinglish");
    expect(screen.getByText("Sirf measurements compare ho sakte hain")).toBeTruthy();
    expect(screen.queryByText("Kuch khaas nahi badla")).toBeNull();
  });
});

describe("doctor page", () => {
  it("puts what needs a doctor first on the doctor's page, and nothing there when nothing does", async () => {
    const { meta, analysis } = await saved(clone(norm));
    renderIn("me", <PrintSheet meta={meta} analysis={analysis} personName="" />);
    expect(screen.queryByTestId("print-safety")).toBeNull();
    cleanup();
    const a = { ...analysis, safety: { ...cases.two.safety, see_today: cases.fast.safety.see_today } } as unknown as typeof analysis;
    renderIn("me", <PrintSheet meta={meta} analysis={a} personName="" />);
    expect(screen.getByTestId("print-safety").textContent).toMatch(/Same day:.*150 times a minute.*Not settled.*Inferior myocardial infarction \(/);
  });
  it("draws the trace at true scale: sized in mm, 1 viewBox unit = 1 mm", async () => {
    const { meta, analysis } = await saved(clone(norm), { note: { tags: ["palpitations"], text: "at night", updatedAt: "2026-12-01T00:00:00Z" } });
    renderIn("me", <PrintSheet meta={meta} analysis={analysis} personName="Papa" />, "hinglish");
    const svg = screen.getByTestId("print-trace");
    const [, , vw, vh] = svg.getAttribute("viewBox")!.split(" ").map(Number);
    expect(svg.getAttribute("width")).toBe(`${vw}mm`);
    expect(svg.getAttribute("height")).toBe(`${vh}mm`);
    const mmPerUnit = parseFloat(svg.getAttribute("width")!) / vw;
    expect(mmPerUnit).toBe(1);
    // every calibration pulse is 10 mm tall (1 mV at 10 mm/mV)
    const cals = svg.querySelectorAll("[data-cal]");
    expect(cals).toHaveLength(4);
    for (const c of Array.from(cals)) {
      const ys = Array.from(c.getAttribute("d")!.matchAll(/V([\d.]+)/g)).map((m) => Number(m[1]));
      expect((Math.max(...ys) - Math.min(...ys)) * mmPerUnit).toBe(10);
    }
    // it fits A4 landscape inside 8 mm margins
    expect(vw).toBeLessThanOrEqual(297 - 2 * 10);
    // English for the doctor, whatever the screen language; notes, model and disclaimer on it
    expect(screen.getByTestId("print-symptoms").textContent).toBe("Palpitations. “at night”");
    expect(screen.getAllByText(/ptbxl71-combined/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/not a medical device and not for diagnosis or treatment/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Normal ECG.*>99%|Normal ECG \d/)).toBeTruthy();
  });
});

describe("My heart page", () => {
  beforeAll(async () => { await import("@/app/my-heart/MyHeart"); }, 60_000);   // the first load is slow on a busy PC, and it isn't what is tested
  it("explains the empty state and links to /read", async () => {
    const { default: MyHeart } = await import("@/app/my-heart/MyHeart");
    renderIn("me", <MyHeart />);
    expect(await screen.findByText("Nothing saved yet")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Read an ECG/ }).getAttribute("href")).toBe("/read");
    expect(screen.getByTestId("usage").textContent).toMatch(/No readings stored yet/);
  });

  it("counts everything kept, not only 12-lead readings", async () => {
    await store.profiles();
    await store.startExperiment({ profileId: "self", measure: "hr", sides: ["after coffee", "before it"], each: 5, design: "pairs" });
    const { default: MyHeart } = await import("@/app/my-heart/MyHeart");
    renderIn("me", <MyHeart />);
    await waitFor(() => expect(screen.getByTestId("usage").textContent).toMatch(/^Kept in this browser: 1 experiment, about /));
    expect(screen.getByRole("button", { name: "Export everything" })).toHaveProperty("disabled", false);
  });

  it("lists a person's readings and undoes a delete", async () => {
    await saved();
    const { default: MyHeart } = await import("@/app/my-heart/MyHeart");
    renderIn("me", <MyHeart />);
    expect(await screen.findByText("Your readings")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete Normal ECG" }));
    await screen.findByText("Deleted “Normal ECG”.");
    expect(await store.readings()).toHaveLength(0);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Undo" })); });
    await waitFor(async () => expect(await store.readings()).toHaveLength(1));
  });
});
