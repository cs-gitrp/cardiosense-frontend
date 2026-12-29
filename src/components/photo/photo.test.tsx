import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import answer from "@/lib/cardiosense/fixtures/photo_1avb.json";
import { apiErrorFrom } from "@/lib/cardiosense/client";
import { REFUSAL_CODES, REFUSAL_TIPS, photoRefusal, withStudy, type PhotoAnalysis, type Printout } from "@/lib/cardiosense/photo";
import { memoryBackend } from "@/lib/keep/backend";
import { setKeepStore } from "@/lib/keep/client";
import { KeepStore } from "@/lib/keep/store";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lang, Lens } from "@/lib/prefs/prefs";
import { photoEn } from "@/lib/i18n/rooms/photo";
import { ReadingView } from "@/components/reading/ReadingView";
import { Uploader } from "@/components/reading/Uploader";
import { SaveToKeep } from "@/components/keep/SaveToKeep";
import { PhotoPanel } from "./PhotoPanel";
import { PhotoRefusalPanel } from "./PhotoRefusalPanel";
import { Translator } from "./Translator";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/read",
  useSearchParams: () => new URLSearchParams(),
}));

const clone = () => JSON.parse(JSON.stringify(answer)) as PhotoAnalysis;
const renderIn = (lens: Lens, ui: React.ReactElement, lang: Lang = "en") =>
  render(<PrefsProvider initial={{ theme: "light", lens, lang }}>{ui}</PrefsProvider>);
const refusal = (code: string, extra: Record<string, unknown> = {}) =>
  photoRefusal(apiErrorFrom(code === "digitiser_unavailable" ? 503 : 422, { error: `server words for ${code}`, code, ...extra }))!;

let store: KeepStore;
beforeEach(() => { store = new KeepStore(memoryBackend()); setKeepStore(store); });
afterEach(() => { cleanup(); setKeepStore(null); });

describe("why we couldn't read this photo", () => {
  it("gives every refusal its cause and all its tips", () => {
    for (const code of REFUSAL_CODES) {
      const w = photoEn.photo.why[code] as Record<string, string>;
      renderIn("me", <PhotoRefusalPanel r={refusal(code)} onAnother={() => {}} />);
      expect(screen.getByText(w.cause), code).toBeTruthy();
      for (let j = 1; j <= REFUSAL_TIPS[code]; j++) expect(screen.getByText(w[`t${j}`]), `${code} t${j}`).toBeTruthy();
      // the server's English words are for the Clinician lens (or a reader of another language), not repeated in Me
      expect(screen.queryByText(/server words/)).toBeNull();
      cleanup();
    }
  });

  it("layout_unknown: the person picks a layout and the same photo is read again with it", () => {
    const onLayout = vi.fn();
    renderIn("me", <PhotoRefusalPanel r={refusal("layout_unknown", { layouts: ["3x4", "6x2", "12x1"] })} onLayout={onLayout} onAnother={() => {}} />);
    const go = screen.getByRole("button", { name: "Read with this layout" }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    const radios = within(screen.getByRole("radiogroup")).getAllByRole("radio");
    expect(radios.map((r) => r.textContent)).toEqual(["3x43 rows of 4 leads", "6x26 rows of 2 leads", "12x112 rows, one lead each"]);
    fireEvent.click(screen.getByRole("radio", { name: /6x2/ }));
    fireEvent.click(go);
    expect(onLayout).toHaveBeenCalledWith("6x2");
  });

  it("no lead labels found: says it may not be a printout, leads with a better photo, and keeps the layout choice behind a door", () => {
    const onLayout = vi.fn(), w = photoEn.photo.why;
    renderIn("me", <PhotoRefusalPanel r={refusal("layout_unknown", { layouts: ["3x4", "6x2", "12x1"], ecg_found: false })} onLayout={onLayout} onAnother={() => {}} />);
    expect(screen.getByText(w.layout_unknown_bare.cause)).toBeTruthy();
    expect(screen.queryByText(w.layout_unknown.cause)).toBeNull();
    expect(screen.getByText(w.layout_unknown_bare.t1)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Try another photo/ }).className).toContain("btn-primary");
    expect(screen.queryByRole("radiogroup")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /It is an ECG printout: let me pick its layout/ }));
    expect(document.activeElement?.textContent).toContain("3x4");   // focus goes to the first layout, not to the page
    fireEvent.click(screen.getByRole("radio", { name: /12x1/ }));
    fireEvent.click(screen.getByRole("button", { name: "Read with this layout" }));
    expect(onLayout).toHaveBeenCalledWith("12x1");
    cleanup();
    renderIn("me", <PhotoRefusalPanel r={refusal("unreadable", { ecg_found: false })} onAnother={() => {}} />);
    expect(screen.getByText(w.unreadable_bare.cause)).toBeTruthy();
    expect(screen.getByText(w.unreadable.t1)).toBeTruthy();
    cleanup();
    // labels read but traces too faint: the plain wording, which is true there
    renderIn("me", <PhotoRefusalPanel r={refusal("unreadable", { reason: "too_little_traced", ecg_found: true, leads: {} })} onAnother={() => {}} />);
    expect(screen.getByText(w.unreadable.cause)).toBeTruthy();
    cleanup();
    // labels found, or a server that does not say: the words and the choice as before
    for (const extra of [{ ecg_found: true }, {}]) {
      renderIn("me", <PhotoRefusalPanel r={refusal("layout_unknown", { layouts: ["3x4"], ...extra })} onLayout={onLayout} onAnother={() => {}} />);
      expect(screen.getByText(w.layout_unknown.cause)).toBeTruthy();
      expect(screen.getByRole("radiogroup")).toBeTruthy();
      cleanup();
    }
  });

  it("too small: asks for the original photo and claims nothing about leads or labels", () => {
    const w = photoEn.photo.why;
    renderIn("me", <PhotoRefusalPanel r={refusal("unreadable", { reason: "too_small" })} onAnother={() => {}} />);
    expect(screen.getByText(w.unreadable_small.cause)).toBeTruthy();
    expect(screen.getByText(w.unreadable_small.t1)).toBeTruthy();
    expect(screen.getByText(w.unreadable_small.t2)).toBeTruthy();
    expect(screen.queryByText(w.unreadable.cause)).toBeNull();
    expect(screen.queryByText(w.leadsNone)).toBeNull();
    expect(screen.queryByText(/lead labels/)).toBeNull();
    expect(screen.getByRole("button", { name: /Try another photo/ }).className).toContain("btn-primary");
  });

  it("unreadable: says which leads were still traced; Clinician sees the server's words; Hinglish", () => {
    const r = refusal("unreadable", { leads: { II: { recovered: 0.95, confidence: 0.5, level: "full" }, V1: { recovered: 0.1, confidence: 0.2, level: "little" } } });
    renderIn("clinician", <PhotoRefusalPanel r={r} onAnother={() => {}} />);
    expect(screen.getByText("Traced well enough: II.")).toBeTruthy();
    expect(screen.getByText(/server words for unreadable/)).toBeTruthy();
    cleanup();
    renderIn("me", <PhotoRefusalPanel r={r} onAnother={() => {}} />, "hinglish");
    expect(screen.getByText("Hum yeh photo kyun nahi padh paaye")).toBeTruthy();
    expect(screen.getByText(/Reader ne kaha: server words/)).toBeTruthy();
  });

  it("a stopped or unavailable digitiser offers to try again", () => {
    const retry = vi.fn();
    renderIn("me", <PhotoRefusalPanel r={refusal("digitiser_failed")} onAnother={() => {}} onRetry={retry} />);
    fireEvent.click(screen.getByRole("button", { name: /Try again/ }));
    expect(retry).toHaveBeenCalled();
  });
});

describe("the photo panel", () => {
  it("draws the picture with each lead's traced line and label, in the picture's own pixels", () => {
    const a = clone();
    const { container } = renderIn("me", <PhotoPanel a={a} src="blob:photo" signal={<p>signal view</p>} />);
    const svg = container.querySelector("svg[role=img]")!;
    expect(svg.getAttribute("viewBox")).toBe(`0 0 ${a.image.width} ${a.image.height}`);
    expect(svg.querySelector("image")!.getAttribute("href")).toBe("blob:photo");
    expect(svg.querySelectorAll("path[data-lead]")).toHaveLength(12);
    expect(within(svg as unknown as HTMLElement).getByText("V4")).toBeTruthy();
    // Me: words for how much was traced, never a confidence
    expect(screen.getByTitle("Traced along less than half").textContent).toMatch(/V4little/);
    expect(screen.queryByText(/confidence 0\./)).toBeNull();
    fireEvent.click(screen.getByLabelText("Show the traced lines"));
    expect(svg.querySelectorAll("path[data-lead]")).toHaveLength(0);
    fireEvent.click(screen.getByRole("radio", { name: "Signal" }));
    expect(screen.getByText("signal view")).toBeTruthy();
  });

  it("turns picture and lines together, keeping labels upright", () => {
    const a = clone();
    const { container } = renderIn("me", <PhotoPanel a={a} src="blob:photo" signal={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Turn the picture a quarter" }));
    const svg = container.querySelector("svg[role=img]")!;
    expect(svg.getAttribute("viewBox")).toBe(`0 0 ${a.image.height} ${a.image.width}`);
    expect(svg.querySelector("g")!.getAttribute("transform")).toBe(`translate(${a.image.height} 0) rotate(90)`);
  });

  it("without a picture (PDF, not kept) draws the lines on plain paper and says so", () => {
    renderIn("me", <PhotoPanel a={clone()} src={null} signal={null} />);
    expect(screen.getByText(/The picture itself isn’t shown here/)).toBeTruthy();
  });

  it("shows measured accuracy by kind instead of a confidence, with the evidence link", () => {
    renderIn("me", <PhotoPanel a={clone()} src={null} signal={null} />);
    expect(screen.getByText("Phone photo of the paper")).toBeTruthy();
    expect(screen.getByText("0.0 dB")).toBeTruthy();
    expect(screen.getByText("19.6 dB")).toBeTruthy();
    const phone = screen.getByRole("button", { name: /Phone photo of the paper/ });
    fireEvent.click(phone);
    expect(phone.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("link", { name: /See the measurements/ }).getAttribute("href")).toMatch(/photo_e2e_kaggle\.json$/);
  });

  it("a PDF is known to be a PDF: its row is marked, nothing to pick", () => {
    const a = clone();
    a.image.kind = "pdf";
    renderIn("me", <PhotoPanel a={a} src={null} signal={null} />);
    expect(screen.getByText("Yours is a PDF.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /PDF from the machine/ }).getAttribute("aria-pressed")).toBe("true");
  });

  it("Clinician: traced %, the tool's confidence with its caveat, digitiser commit and licence, timings", () => {
    renderIn("clinician", <PhotoPanel a={clone()} src={null} signal={null} />);
    expect(screen.getAllByText("49% traced").length).toBe(1);
    expect(screen.getByText("segmentation confidence 0.36")).toBeTruthy();
    expect(screen.getByText(/did not track the tracing error \(Spearman -0\.18\)/)).toBeTruthy();
    expect(screen.getByText(/Open-ECG-Digitizer, commit 345f44e/)).toBeTruthy();
    expect(screen.getByText(/^CC BY-SA 4\.0 \(Stenhede et al\./)).toBeTruthy();
    expect(screen.getByText(/tracing 0\.1 s, text 4\.6 s, reading 2\.5 s, total 7\.1 s/)).toBeTruthy();
  });

  it("speaks Hinglish", () => {
    renderIn("me", <PhotoPanel a={clone()} src={null} signal={null} />, "hinglish");
    expect(screen.getByText("Aapki photo, jaise humne trace ki")).toBeTruthy();
    expect(screen.getByText("Paper ki phone photo")).toBeTruthy();
  });
});

describe("paper translator", () => {
  it("plain words, the machine's doubt, unknown lines verbatim, our call beside, and the secondary source", () => {
    renderIn("me", <Translator p={clone().printout} />);
    expect(screen.getByText("Sinusrhythmwith1stdegreeA-Vblock")).toBeTruthy();
    expect(screen.getByText("No plain wording for this line: ask your doctor what it means.")).toBeTruthy();
    expect(screen.getByText("The machine itself was unsure (possible)")).toBeTruthy();
    expect(screen.getByText(/The P wave \(the upper chambers' signal\)/)).toBeTruthy();
    expect(screen.getByText(/Left atrial overload\/enlargement · probability 5%/)).toBeTruthy();
    expect(screen.getByText(/doctors changed 31\.3%/)).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /Read the study/ })[0].getAttribute("href")).toBe("https://doi.org/10.1093/ehjdh/ztaf119");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("an emergency line brings the 112 card; overrule numbers are shown with their source", () => {
    const p: Printout = { available: true, header: null, statements: [
      { text: "ACUTE MI", matched: "ACUTE_MI", ptbxl: null, plain: { en: "The machine flagged a pattern.", hinglish: "h" }, machine_unsure: null, overrule: null, urgent: true },
      { text: "Anterior infarct", matched: "ANTERIOR_INFARCT_AU", ptbxl: "AMI", plain: { en: "A pattern in the front chest leads.", hinglish: "h" }, machine_unsure: null, urgent: false,
        overrule: { source: "ge12sl_159630", rate: 0.446, says: "Doctors deleted 'anterior infarct' in 44.6% of the GE 12SL reports that printed it.", reference_status: "secondary", reference: "as summarised" },
        our_call: { code: "AMI", name: "Anterior myocardial infarction", call: "unlikely", probability: 0.03 } },
    ] };
    renderIn("clinician", <Translator p={p} />);
    expect(screen.getByRole("alert").textContent).toMatch(/call 112 now/);
    expect(screen.getByText("emergency line")).toBeTruthy();
    expect(screen.getByText(/44\.6%/)).toBeTruthy();
    expect(screen.getByText(/unlikely, probability 3%/)).toBeTruthy();
    expect(screen.queryByText("as summarised")).toBeNull();
    expect(screen.getByText(/^Chiu IM, Sahashi Y/)).toBeTruthy();
  });

  it("a photo read earlier gets the study's own words; a new answer is shown as it comes", () => {
    const old = { source: "ge12sl_159630", says: "Prolonged QT was the statement doctors most often ADDED to GE 12SL reports.", reference_status: "secondary" };
    expect(withStudy(old)).toMatchObject({ says: expect.stringMatching(/^Doctors added prolonged QT to 5\.6% of GE 12SL reports/), reference_status: "primary" });
    expect(withStudy({ source: "weill_cornell_rhythm", says: "Paced rhythms made up 45.7% of computer rhythm errors in one hospital study." })!.says).toMatch(/in people with pacemakers\.$/);
    const fresh = { source: "ge12sl_159630", says: "Anything new.", url: "https://example.org/a", reference: "r", reference_status: "primary" };
    expect(withStudy(fresh)).toBe(fresh);
    const unknown = { source: "another_study", says: "x" };
    expect(withStudy(unknown)).toBe(unknown);
    expect(withStudy(null)).toBeNull();
  });

  it("printed details and printed vs measured, with the flags explained", () => {
    renderIn("learner", <Translator p={clone().printout} />);
    expect(screen.getByText("05-03-24")).toBeTruthy();
    expect(screen.getByText("day and month could be either way round")).toBeTruthy();
    expect(screen.getByText("61 years")).toBeTruthy();
    expect(screen.getByText("50° / 40° / 45°")).toBeTruthy();
    const table = screen.getByRole("table");
    const pr = within(table).getByRole("rowheader", { name: "PR" }).closest("tr")!;
    expect(within(pr).getByText("160 ms")).toBeTruthy();
    expect(within(pr).getByText("192 ms")).toBeTruthy();
    expect(within(pr).getByText("+32")).toBeTruthy();
    expect(within(pr).getByText("differs")).toBeTruthy();
    const qrs = within(table).getByRole("rowheader", { name: "QRS" }).closest("tr")!;
    expect(within(qrs).getByText("agrees")).toBeTruthy();
    expect(screen.getByText(/4 of 6 differ by more than we allow/)).toBeTruthy();
  });

  it("no text read: says so, and that handwriting isn't read", () => {
    renderIn("me", <Translator p={{ available: false, reason: "The printed text could not be read from this image.", header: null, statements: [] }} />);
    expect(screen.getByText("We couldn’t read any text on this printout.")).toBeTruthy();
    expect(screen.getByText("Handwriting is not read.")).toBeTruthy();
  });
});

describe("a photo reading in the reading view", () => {
  it("shows the photo panel and the translator instead of the bare viewer", () => {
    renderIn("me", <ReadingView analysis={clone()} title="ecg.png" photoSrc="blob:x" />);
    expect(screen.getByRole("heading", { name: "Your photo, as we traced it" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "What the printout says" })).toBeTruthy();
  });
  it("puts an urgent printed line's 112 card at the top", () => {
    const a = clone();
    a.printout.statements[2].urgent = true;
    renderIn("me", <ReadingView analysis={a} title="ecg.png" />);
    expect(screen.getAllByText("The printout has an emergency line on it")).toHaveLength(1);
  });
});

describe("uploading a photo", () => {
  const pick = (files: File[]) => {
    const input = screen.getByLabelText("Choose ECG files") as HTMLInputElement;
    fireEvent.change(input, { target: { files } });
  };
  it("sends one picture to the photo reader, with the honest note", async () => {
    const onPhoto = vi.fn();
    renderIn("me", <Uploader onSubmit={vi.fn()} busy={false} onPhoto={onPhoto} onWatch={vi.fn()} />);
    pick([new File(["x"], "ecg.jpg", { type: "image/jpeg" })]);
    expect(await screen.findByText(/the photo reader will trace it/)).toBeTruthy();
    expect(screen.getByText(/A phone photo loses detail, so check the traced lines against your printout/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Read this photo" }));
    expect(onPhoto).toHaveBeenCalledWith(expect.objectContaining({ name: "ecg.jpg" }), null, { age: null, sex: null });
  });
  it("reads one picture here, and offers to read several into My heart one after another", async () => {
    renderIn("me", <Uploader onSubmit={vi.fn()} busy={false} onPhoto={vi.fn()} />);
    pick([new File(["x"], "a.jpg"), new File(["y"], "b.jpg")]);
    const go = await screen.findByRole("link", { name: "Read all 2 into My heart" });
    expect(go.getAttribute("href")).toBe("/my-heart/photos");
    expect((screen.getByRole("button", { name: "Read this photo" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("asks whether a PDF is a paper ECG or a watch ECG, then sends it the right way", async () => {
    const onPhoto = vi.fn(), onWatch = vi.fn();
    renderIn("me", <Uploader onSubmit={vi.fn()} busy={false} onPhoto={onPhoto} onWatch={onWatch} />);
    pick([new File(["%PDF"], "print.pdf", { type: "application/pdf" })]);
    fireEvent.click(await screen.findByRole("radio", { name: "A paper ECG printout" }));
    expect(screen.getByText(/trace its first page/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Read this photo" }));
    expect(onPhoto).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("radio", { name: /A watch ECG/ }));
    fireEvent.click(screen.getByRole("button", { name: "Open in the watch diary" }));
    expect(onWatch).toHaveBeenCalled();
  });
});

describe("saving a photo reading to My heart", () => {
  it("asks which date an ambiguous printed date is, and keeps the photo only when chosen", async () => {
    const a = clone();
    const file = new File([new Uint8Array(2048)], "ecg.png", { type: "image/png" });
    renderIn("me", <SaveToKeep analysis={a} title="ecg.png" source={{ kind: "photo", name: "ecg.png" }}
      photo={{ file, date: { text: "05-03-24", iso: "2024-03-05", other: "2024-05-03" } }} />);
    fireEvent.click(screen.getByRole("button", { name: /Save to My heart/ }));
    expect(await screen.findByText("The printout is dated 05-03-24.")).toBeTruthy();
    expect((screen.getByLabelText("When was it recorded? (optional)") as HTMLInputElement).value).toBe("");
    fireEvent.click(screen.getByRole("radio", { name: "3 May 2024" }));
    fireEvent.click(screen.getByLabelText("Keep the photo on this device (2 KB)"));
    await screen.findByRole("radio", { name: /Me/ });
    fireEvent.click(screen.getByRole("button", { name: "Save to Me" }));
    await waitFor(async () => expect(await store.readings()).toHaveLength(1));
    const [m] = await store.readings();
    expect(m.recordedAt).toBe("2024-05-03");
    expect(m.source).toEqual({ kind: "photo", name: "ecg.png" });
    expect(m.photoBytes).toBe(2048);
    const r = await store.reading(m.id);
    expect(r!.photo!.dataUrl).toMatch(/^data:image\/png;base64,/);
  });

  it("an unambiguous printed date fills itself in; without the tick, no photo is kept", async () => {
    const file = new File([new Uint8Array(10)], "ecg.png", { type: "image/png" });
    renderIn("me", <SaveToKeep analysis={clone()} title="ecg.png" source={{ kind: "photo", name: "ecg.png" }}
      photo={{ file, date: { text: "25/11/2026", iso: "2026-11-25", other: null } }} />);
    fireEvent.click(screen.getByRole("button", { name: /Save to My heart/ }));
    await screen.findByRole("radio", { name: /Me/ });
    expect((screen.getByLabelText("When was it recorded? (optional)") as HTMLInputElement).value).toBe("2026-11-25");
    fireEvent.click(screen.getByRole("button", { name: "Save to Me" }));
    await waitFor(async () => expect(await store.readings()).toHaveLength(1));
    const [m] = await store.readings();
    expect(m.recordedAt).toBe("2026-11-25");
    expect(m.photoBytes).toBeUndefined();
    expect((await store.reading(m.id))!.photo).toBeNull();
  });
});
