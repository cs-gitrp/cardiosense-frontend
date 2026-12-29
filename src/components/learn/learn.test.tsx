import { readFileSync } from "node:fs";
import { inTesting } from "@/lib/cardiosense/words";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lang, Lens } from "@/lib/prefs/prefs";
import { FINDINGS, SOURCES } from "@/lib/cardiosense/findings";
import { EXAMPLES, MODEL_TEST, PREVALENCE, nameFor } from "@/lib/cardiosense/findings/atlas";
import { HABITS, HABIT_SOURCES } from "@/lib/cardiosense/habits";
import { en, hinglish } from "@/lib/i18n";
import { StatementRow } from "@/components/reading/CallList";
import type { Statement } from "@/lib/cardiosense/types";
import atriaCheck from "@/lib/see/atria-check.json";
import { AtlasIndex } from "./AtlasIndex";
import { specimenFor } from "./beats";
import { FindingView } from "./FindingView";
import { Habits } from "./Habits";
import { Specimen } from "./Specimen";
import { Trace } from "./Trace";

function renderIn(lens: Lens, ui: React.ReactElement, lang: Lang = "en") {
  return render(<PrefsProvider initial={{ theme: "light", lens, lang }}>{ui}</PrefsProvider>);
}

// Example ECGs stay "loading" unless a test says otherwise, so the viewer's own axis numbers stay out of the checks.
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("atlas index", () => {
  it("lists all 71 findings by section, each linking to its page", () => {
    renderIn("me", <AtlasIndex />);
    expect(screen.getByRole("heading", { level: 1, name: "A field guide to 71 heartbeats" })).toBeTruthy();
    expect(screen.getByText("The heart atlas")).toBeTruthy();
    const links = screen.getAllByRole("link").filter((a) => /^\/learn\/[a-z0-9-]+$/.test(a.getAttribute("href") ?? "") && !["/learn/habits", "/learn/playground"].includes(a.getAttribute("href") ?? ""));
    expect(links).toHaveLength(71);
    expect(screen.getByRole("heading", { level: 2, name: /Conduction/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Read the habits/ }).getAttribute("href")).toBe("/learn/habits");
    expect(screen.getByRole("link", { name: "Open the ECG playground" }).getAttribute("href")).toBe("/learn/playground");
  }, 15000); // the first drawing of all 71 rows is slow on a busy computer
  it("searches names, codes and both languages' plain text, and says so when nothing matches", () => {
    renderIn("me", <AtlasIndex />);
    const box = screen.getByLabelText("Search the findings");
    fireEvent.change(box, { target: { value: "fibrillation" } });
    expect(screen.getByRole("link", { name: /Atrial fibrillation/ })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Sinus rhythm/ })).toBeNull();
    fireEvent.change(box, { target: { value: "kaanp" } }); // Hinglish plain text of AFIB
    expect(screen.getByRole("link", { name: /Atrial fibrillation/ })).toBeTruthy();
    fireEvent.change(box, { target: { value: "lao/lae" } });
    expect(screen.getByRole("link", { name: new RegExp(nameFor("LAO/LAE")) })).toBeTruthy();
    fireEvent.change(box, { target: { value: "zzzz" } });
    expect(screen.getByText(/Nothing matches/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Clear search" })[0]);
    expect(screen.getByText(`71 of 71 findings`)).toBeTruthy();
  });
  it("adds codes and counts only outside the Me lens", () => {
    const { unmount } = renderIn("me", <AtlasIndex />);
    expect(screen.queryByText("AFIB")).toBeNull();
    expect(screen.queryByText(/\d records/)).toBeNull();
    unmount();
    renderIn("clinician", <AtlasIndex />);
    expect(screen.getByText("AFIB")).toBeTruthy();
    expect(screen.getAllByText(/1,514 records/).length).toBe(1);
  });
  it("speaks Hinglish, keeping finding names as they are", () => {
    renderIn("me", <AtlasIndex />, "hinglish");
    expect(screen.getByRole("heading", { level: 1, name: "71 dhadkanon ki field guide" })).toBeTruthy();
    expect(screen.getByText("Dil ka atlas")).toBeTruthy();
    expect(screen.getByText("71 mein se 71 findings")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Atrial fibrillation/ }).textContent).toMatch(/kaanp/);
  });
});

describe("the atlas's traces", () => {
  it("has a real strip for every finding, from one of its own labelled examples, and nothing else", () => {
    const { strips } = JSON.parse(readFileSync("public/home/atlas-beats.json", "utf8")) as { strips: Record<string, { r: number; y: number[] }> };
    expect(Object.keys(strips).sort()).toEqual(FINDINGS.map((f) => f.code).sort());
    for (const f of FINDINGS) {
      const s = specimenFor(f.code)!, ex = EXAMPLES.statements[f.code].find((e) => e.ecg_id === s.id)!;
      expect(ex, f.code).toBeTruthy();
      const { ecg } = JSON.parse(readFileSync(`public${ex.path}`, "utf8")) as { ecg: { leads: string[]; signal: number[][] } };
      const lead = ecg.signal.map((row) => Math.round(row[ecg.leads.indexOf(s.lead)] * 100)), y = strips[f.code].y, steps = y.slice(1).map((v, i) => v - y[i]);
      // the strip is a stretch of that lead with one constant taken off: the same steps from sample to sample (to a rounding)
      const at = lead.findIndex((_, i) => i + y.length <= lead.length && steps.every((d, k) => Math.abs(lead[i + k + 1] - lead[i + k] - d) <= 1));
      expect(at, f.code).toBeGreaterThanOrEqual(0);
    }
    // reads and searches 71 example ECGs from disk: past the 5 s default on a slow disk under load, which is not a failure
  }, 30_000);
  it("falls back to honest words, not a drawn stand-in, for a finding without one", () => {
    renderIn("me", <Trace code="NOT-THERE" beat={undefined} on={false} />);
    expect(screen.getByText("No example")).toBeTruthy();
  });
  it("keeps what a search leaves out from the keyboard and screen readers while it fades", () => {
    const { container } = renderIn("me", <AtlasIndex />);
    fireEvent.change(screen.getByLabelText("Search the findings"), { target: { value: "fibrillation" } });
    const out = container.querySelector("[data-code='SR']")!;
    expect(out.getAttribute("aria-hidden")).toBe("true");
    expect(out.querySelector("a")!.tabIndex).toBe(-1);
  });
});

/** Two made-up recordings: a steady one, and one whose spikes are wider. */
const recording = (width: number) => ({ fs: 100, leads: ["I", "II", "V1"], signal: Array.from({ length: 1000 }, (_, i) => { const d = (i % 80) - 40, v = Math.exp(-((d / width) ** 2)); return [0.6 * v, v, -0.8 * v]; }) });

describe("the specimen", () => {
  beforeEach(() => { vi.stubGlobal("fetch", vi.fn(async (path: string) => new Response(JSON.stringify({ ecg: recording(path === "/atlas/norm/57.json" ? 2 : 5) })))); });
  it("lays a one-beat finding over a usual beat, slid apart by a real slider, and says they are two people", async () => {
    renderIn("me", <Specimen code="CRBBB" />);
    const slider = await screen.findByRole("slider", { name: "Slide the two beats apart" });
    fireEvent.change(slider, { target: { value: "0" } });
    expect(slider.getAttribute("aria-valuetext")).toBe("Together");
    fireEvent.change(slider, { target: { value: "100" } });
    expect(slider.getAttribute("aria-valuetext")).toBe("Apart");
    expect(screen.getByText(/not one person before and after/)).toBeTruthy();
    expect(screen.getByText(/PTB-XL record 5212, lead V1/)).toBeTruthy();
  });
  it("runs a rhythm as two strips with the gaps measured, and can be held", async () => {
    const { container } = renderIn("me", <Specimen code="AFIB" />);
    fireEvent.change(await screen.findByRole("slider", { name: "Move through both recordings" }), { target: { value: "30" } });
    expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toBe("3.0 seconds in");
    expect(screen.getByRole("button", { name: "Run the paper" })).toBeTruthy();
    expect(container.querySelector(".sp-gaps")!.textContent).toContain("0.80");
  });
});

describe("finding page", () => {
  it("tells the Me lens in plain words: no code, no criteria, no AUC, whole numbers only", () => {
    renderIn("me", <FindingView code="CRBBB" />);
    const name = nameFor("CRBBB");
    expect(screen.getByRole("heading", { level: 1, name })).toBeTruthy();
    expect(screen.queryByText("CRBBB")).toBeNull();
    expect(screen.queryByText("How to spot it")).toBeNull();
    expect(screen.queryByText(/AUC/)).toBeNull();
    const m = MODEL_TEST.statements.CRBBB;
    expect(screen.getByText(`Of ${m.positives} test ECGs that had this finding, the models called it likely on ${inTesting({ code: "CRBBB" }).right}.`)).toBeTruthy();
    const model = screen.getByRole("heading", { name: "How well our models read it" }).closest("section")!;
    expect(model.textContent).not.toMatch(/\d\.\d/);
    expect(screen.getByText(/In PTB-XL, 541 of 21,799 ECGs carry this finding: about 2 in every 100\./)).toBeTruthy();
  });
  it("adds how to spot it for the Learner, and codes, criteria and the full numbers for the Clinician", () => {
    const f = FINDINGS.find((x) => x.code === "CRBBB")!;
    const { unmount } = renderIn("learner", <FindingView code="CRBBB" />);
    expect(screen.getByText("How to spot it")).toBeTruthy();
    expect(document.body.textContent).toContain(f.spot);  // its terms are tappable, so the sentence spans several nodes
    expect(screen.getByText(`AUC ${MODEL_TEST.statements.CRBBB.auc.toFixed(3)}:`, { exact: false })).toBeTruthy();
    unmount();
    renderIn("clinician", <FindingView code="CRBBB" />);
    const m = MODEL_TEST.statements.CRBBB;
    expect(screen.getByText("Criteria")).toBeTruthy();
    expect(screen.getByText(new RegExp(`^CRBBB`))).toBeTruthy();
    expect(screen.getByText(`${m.auc.toFixed(3)} (${m.aucCi95[0].toFixed(3)}–${m.aucCi95[1].toFixed(3)})`)).toBeTruthy();
    expect(screen.getByText(`${(m.sensitivity! * 100).toFixed(1)}%`)).toBeTruthy();
    expect(screen.getByText(`${m.positives} / ${m.n.toLocaleString("en-US")}`)).toBeTruthy();
    expect(screen.getByText(SOURCES[f.sources[0]].title).getAttribute("href")).toBe(SOURCES[f.sources[0]].url);
  });
  it("says 'too few examples to judge' for statements with fewer than 10 test positives", () => {
    const few = Object.entries(MODEL_TEST.statements).filter(([, m]) => m.positives < 10).map(([c]) => c);
    expect(few.length).toBeGreaterThan(0);
    for (const code of few) {
      const { unmount } = renderIn("me", <FindingView code={code} />);
      expect(screen.getByText(/Too few examples to judge/), code).toBeTruthy();
      expect(screen.queryByText(/called it likely/), code).toBeNull();
      unmount();
    }
  });
  it("speaks Hinglish, with the name and every number unchanged", () => {
    renderIn("me", <FindingView code="AFIB" />, "hinglish");
    expect(screen.getByRole("heading", { level: 1, name: "Atrial fibrillation" })).toBeTruthy();
    expect(screen.getByText(/Jaldi doctor ko dikhayein\. Akele mein yeh emergency nahi hai\./)).toBeTruthy();
    expect(screen.getByText(/PTB-XL mein 21,799 mein se 1,514 ECG par yeh finding hai/)).toBeTruthy();
    expect(screen.getByText("Asli examples")).toBeTruthy();
  });
  it("puts the emergency number first for urgent findings", () => {
    const urgent = FINDINGS.find((f) => f.care === "urgent")!;
    renderIn("me", <FindingView code={urgent.code} />);
    expect(screen.getByText(/call 112 for emergency help/)).toBeTruthy();
  });
  it("shows a real example in the viewer, credited, and lets the reader pick another", async () => {
    const ecg = { fs: 100, leads: ["I", "II"], signal: Array.from({ length: 1000 }, (_, i) => [Math.sin(i / 10), Math.cos(i / 10)]) };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ meta: {}, ecg })));
    vi.stubGlobal("fetch", fetchMock);
    renderIn("learner", <FindingView code="AFIB" />);
    const ex = EXAMPLES.statements.AFIB;
    expect(ex).toHaveLength(5);
    expect(fetchMock).toHaveBeenCalledWith(ex[0].path, expect.anything());
    expect(await screen.findByRole("img", { name: new RegExp(`PTB-XL record ${ex[0].ecg_id}`) }).catch(() => screen.findAllByText(`PTB-XL record ${ex[0].ecg_id}`))).toBeTruthy();
    expect(screen.getByText(/CC BY 4\.0/)).toBeTruthy();
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "Choose an example" })).getByRole("radio", { name: "3" }));
    expect(fetchMock).toHaveBeenLastCalledWith(ex[2].path, expect.anything());
  });
  it("says so when an example can't be loaded, and can try again", async () => {
    const fetchMock = vi.fn(async () => new Response("nope", { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    renderIn("me", <FindingView code="NORM" />);
    expect(await screen.findByText(/couldn’t be loaded/)).toBeTruthy();
    const before = fetchMock.mock.calls.length;   // the viewer's example, and the two recordings of the specimen above it
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(fetchMock).toHaveBeenCalledTimes(before + 1);
    expect(fetchMock).toHaveBeenLastCalledWith(EXAMPLES.statements.NORM[0].path, expect.anything());
    fireEvent.click(screen.getByRole("button", { name: "Load them again" }));
    expect(fetchMock).toHaveBeenCalledTimes(before + 3);
  });
});

/** Every number on a page must come from a snapshot, the finding's cited text, the sources or the fixed words. */
function numbersIn(text: string): number[] {
  return Array.from(text.matchAll(/(?<![A-Za-z\d.])(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?![A-Za-z\d])/g)).map((m) => Number(m[0].replace(/,/g, "")));
}
/** Text nodes joined by spaces, so "it is" + "9,514" doesn't read as "is9,514". */
function textOf(el: HTMLElement): string {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) parts.push(n.textContent ?? "");
  return parts.join(" ");
}
function allowedFor(code: string): number[] {
  const f = FINDINGS.find((x) => x.code === code)!;
  const m = MODEL_TEST.statements[code];
  const fromSnapshots = numbersIn(JSON.stringify([PREVALENCE.statements[code], PREVALENCE.records, PREVALENCE.testRecords, m, MODEL_TEST.bundle, MODEL_TEST.dataset, MODEL_TEST.thresholdRule, MODEL_TEST.minPositives, EXAMPLES.statements[code]]));
  const derived = [
    Object.keys(PREVALENCE.statements).length, // "rank r of 71"
    ...((w) => [w.right ?? 0, w.calls ?? 0, w.right != null && w.calls ? Math.round((w.right / w.calls) * 100) : 0])(inTesting({ code })), // the reader's own calls on test ECGs
    ...EXAMPLES.statements[code].map((_, k) => k + 1), // example picker
    ...(code === "2AVB" ? [atriaCheck.isp.records, atriaCheck.isp.read, atriaCheck.isp.records - atriaCheck.isp.read, Math.floor(atriaCheck.isp.sensitivity * 100), Math.floor(atriaCheck.isp.precision * 100)] : []), // how well each P wave is found
  ];
  const text = [JSON.stringify(en), JSON.stringify(hinglish), f.me.en, f.me.hinglish, f.spot, JSON.stringify(SOURCES)].join(" ");
  return [...fromSnapshots, ...derived, ...numbersIn(text)];
}
function unknown(shown: number[], allowed: number[]): number[] {
  return shown.filter((x) => {
    const decimals = String(x).split(".")[1]?.length ?? 0;
    const tol = 0.5 * 10 ** -decimals + 1e-9;
    return !allowed.some((v) => Math.abs(v - x) <= tol || Math.abs(v * 100 - x) <= tol);
  });
}

describe("no invented numbers", () => {
  it("every number on every finding page, in every lens and language, traces to a snapshot or a cited text", () => {
    for (const f of FINDINGS) {
      for (const lens of ["me", "learner", "clinician"] as Lens[]) {
        for (const lang of ["en", "hinglish"] as Lang[]) {
          const { container, unmount } = renderIn(lens, <FindingView code={f.code} />, lang);
          expect(unknown(numbersIn(textOf(container)), allowedFor(f.code)), `${f.code} ${lens} ${lang}`).toEqual([]);
          unmount();
        }
      }
    }
  }, 30000);
  it("catches a number that isn't from the snapshots", () => {
    expect(unknown([0.777, 1234], allowedFor("AFIB"))).toEqual([0.777, 1234]);
  });
});

describe("everyday heart habits", () => {
  it("covers the eight habits, each citing WHO, ICMR or AHA pages", () => {
    renderIn("me", <Habits />);
    expect(screen.getByRole("heading", { level: 1, name: "Everyday heart habits" })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(8);
    for (const h of HABITS) {
      expect(h.sources.length, h.id).toBeGreaterThan(0);
      for (const id of h.sources) expect(HABIT_SOURCES[id].url).toMatch(/^https:\/\/([a-z]+\.)?(who\.int|heart\.org|nin\.res\.in)\//);
    }
    expect(screen.getByText(/at least 150 minutes of moderate activity a week/)).toBeTruthy();
    expect(screen.getByText(/less than 5 g of salt/)).toBeTruthy();
  });
  it("never names a medicine or a dose, in either language", () => {
    const words = JSON.stringify([en.learn.habits, hinglish.learn.habits]);
    expect(words).not.toMatch(/\b(mg|dose|dosage|tablet|pill|medicine|medication|dawai|dawa)\b/i);
  });
  it("speaks Hinglish with the same numbers", () => {
    renderIn("me", <Habits />, "hinglish");
    expect(screen.getByRole("heading", { level: 1, name: "Dil ke liye rozana ki aadatein" })).toBeTruthy();
    expect(screen.getByText(/kam se kam 150 minute/)).toBeTruthy();
    expect(screen.getByText(/140\/90 mmHg/)).toBeTruthy();
  });
});

describe("lesson from your own reading", () => {
  const s = { code: "LAO/LAE", name: "Left atrial overload/enlargement", probability: 0.8, threshold: 0.5, test_auc: 0.9, call: "likely" } as unknown as Statement;
  for (const lens of ["me", "learner", "clinician"] as Lens[]) {
    it(`links a finding in the reading to its atlas page (${lens})`, () => {
      renderIn(lens, <ul><StatementRow s={s} group="likely" /></ul>);
      expect(screen.getByRole("link", { name: "Learn about this" }).getAttribute("href")).toBe("/learn/lao-lae");
    });
  }
});
