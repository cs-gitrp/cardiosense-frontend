import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import caution from "@/lib/cardiosense/fixtures/caution.json";
import light from "@/lib/cardiosense/fixtures/light.json";
import norm from "@/lib/cardiosense/fixtures/norm.json";
import partial from "@/lib/cardiosense/fixtures/partial.json";
import refused from "@/lib/cardiosense/fixtures/refused.json";
import routed from "@/lib/cardiosense/fixtures/routed.json";
import type { Analysis } from "@/lib/cardiosense/types";
import { ReadingView } from "./ReadingView";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lang, Lens } from "@/lib/prefs/prefs";

function renderIn(lens: Lens, ui: React.ReactElement, lang: Lang = "en") {
  return render(<PrefsProvider initial={{ theme: "light", lens, lang }}>{ui}</PrefsProvider>);
}
import { Uploader } from "./Uploader";
import { DemoPicker } from "./DemoPicker";
import { ErrorState } from "@/components/system/States";
import { ApiError } from "@/lib/cardiosense/client";
import samples from "@/lib/cardiosense/fixtures/samples.json";
import type { Sample } from "@/lib/cardiosense/types";

afterEach(cleanup);
const A = (x: unknown) => x as Analysis;

describe("<ReadingView>", () => {
  it("shows a clean reading: status, model, likely calls, measurements", () => {
    renderIn("clinician", <ReadingView analysis={A(norm)} title="Normal ECG" />);
    expect(screen.getByRole("heading", { level: 1, name: "Normal ECG" })).toBeTruthy();
    expect(screen.getByText("Read")).toBeTruthy();
    expect(screen.getByText("Full model (ECGFounder + ResNet ×5)")).toBeTruthy();
    expect(screen.getByText(/0\.938/)).toBeTruthy();
    const likely = screen.getByRole("button", { name: /Likely/ }).closest("section")!;
    expect(within(likely).getByText("Sinus rhythm")).toBeTruthy();
    expect(within(likely).getByText("Normal ECG")).toBeTruthy();
    expect(screen.getByText("Heart rate")).toBeTruthy();
    expect(screen.getByText(/CardioSense is not a medical device/)).toBeTruthy();
    expect(screen.queryByText(/wander-trained/)).toBeNull();
  });

  it("explains routing quietly, without a caution", () => {
    render(<ReadingView analysis={A(routed)} title="RBBB" />);
    expect(screen.getByText("Read by the wander-trained models.")).toBeTruthy();
    expect(screen.getByText(/Baseline wander measured at 0\.46 mV/)).toBeTruthy();
    expect(screen.getByText("Full model, trained with baseline wander")).toBeTruthy();
    expect(screen.queryByText("Why the caution")).toBeNull();
  });

  it("says why a caution was raised", () => {
    render(<ReadingView analysis={A(caution)} title="Paced" />);
    expect(screen.getByText("Read, with cautions")).toBeTruthy();
    expect(screen.getByText("Why the caution")).toBeTruthy();
  });

  it("shows no statements at all for a refused recording, but still the viewer and quality", () => {
    render(<ReadingView analysis={A(refused)} title="flat.csv" />);
    expect(screen.getByText("Not read")).toBeTruthy();
    expect(screen.getByText(/No findings were read/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Likely/ })).toBeNull();
    expect(screen.getByText("Unreadable")).toBeTruthy();
    expect(screen.getByText(/flat line, so there is nothing to draw/)).toBeTruthy();  // the viewer says why
  });

  it("names the model and lead set for partial and short recordings", () => {
    render(<ReadingView analysis={A(partial)} title="limb.csv" />);
    expect(screen.getByText("Missing-leads model")).toBeTruthy();
    expect(screen.getByText(/the six limb leads only/)).toBeTruthy();
    cleanup();
    render(<ReadingView analysis={A(light)} title="short.csv" />);
    expect(screen.getByText("Light model (ResNet ×5)")).toBeTruthy();
  });

  it("opens the other groups on demand", () => {
    render(<ReadingView analysis={A(norm)} title="Normal ECG" />);
    const btn = screen.getByRole("button", { name: /Unlikely/ });
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(btn);
    expect(btn.getAttribute("aria-expanded")).toBe("true");
  });
});

describe("<ReadingView> lenses", () => {
  const likelyOf = () => screen.getByRole("button", { name: /Likely/ }).closest("section")!;

  it("Me: plain words and how much it matters, no codes or decimals", () => {
    renderIn("me", <ReadingView analysis={A(norm)} title="Normal ECG" />);
    const likely = likelyOf();
    expect(within(likely).getByText(/No abnormality was seen in this recording/)).toBeTruthy();
    expect(within(likely).getAllByText("Common, usually harmless").length).toBeGreaterThan(0);
    expect(within(likely).queryByText("NORM")).toBeNull();
    expect(within(likely).queryByText(/%/)).toBeNull();
    expect(screen.queryByText(/0\.938/)).toBeNull();
    expect(screen.getByRole("link", { name: "How well does it work?" })).toBeTruthy();
  });

  it("a finding it called unlikely is never explained as if it were there, and an uncalled Normal says nothing", () => {
    const a = JSON.parse(JSON.stringify(norm)) as Analysis;
    for (const s of a.diagnosis.statements) if (s.code === "NORM") s.call = "unlikely";
    renderIn("me", <ReadingView analysis={a} title="x" />);
    const group = screen.getByRole("button", { name: /^Unlikely/ }).closest("section")!;
    fireEvent.click(within(group).getByRole("button", { name: /^Unlikely/ }));
    const all = within(group).queryByRole("button", { name: /Show all/ });
    if (all) fireEvent.click(all);
    for (const b of within(group).queryAllByRole("button", { name: "What is this?" })) fireEvent.click(b);
    const row = (code: string) => group.querySelector(`[data-guide-field="diagnosis.statements.${code}"]`)!;
    expect(row("IMI").textContent).toContain("On yours it was called unlikely.");
    expect(row("IMI").textContent).not.toContain("There are signs");
    expect(row("NORM").textContent).not.toContain("No abnormality was seen");
    expect(within(row("NORM") as HTMLElement).queryByRole("button")).toBeNull();
  });

  it("Learner: the same words plus how to spot it, and the probability", () => {
    renderIn("learner", <ReadingView analysis={A(norm)} title="Normal ECG" />);
    const likely = likelyOf();
    expect(within(likely).getAllByText("How to spot it").length).toBeGreaterThan(0);
    expect(likely.textContent).toMatch(/A P wave before every QRS/);  // QRS itself is a word you can tap
    expect(within(likely).getAllByText(/%/).length).toBeGreaterThan(0);
    expect(screen.getByText(/out of 1 at telling findings apart/)).toBeTruthy();
  });

  it("Clinician: codes, cut-offs, test AUC, criteria with sources", () => {
    renderIn("clinician", <ReadingView analysis={A(norm)} title="Normal ECG" />);
    const likely = likelyOf();
    expect(within(likely).getByText("NORM")).toBeTruthy();
    expect(within(likely).getAllByText(/test AUC/).length).toBeGreaterThan(0);
    expect(within(likely).getAllByText(/Criteria:/).length).toBeGreaterThan(0);
    expect(within(likely).getAllByRole("link").length).toBeGreaterThan(0);
    expect(within(likely).queryByText(/No abnormality was seen/)).toBeNull();
  });

  it("Hinglish: the plain words and labels switch, the numbers and names do not", () => {
    renderIn("me", <ReadingView analysis={A(norm)} title="Normal ECG" />, "hinglish");
    expect(screen.getByText("Padh liya")).toBeTruthy();
    expect(screen.getAllByText(/Is recording mein koi abnormality nahi dikhi/).length).toBeGreaterThan(0);
    expect(screen.getByText("Normal ECG", { selector: "span" })).toBeTruthy();
  });

  it("puts emergency help first when a likely finding can mean reduced blood flow now", () => {
    const a = JSON.parse(JSON.stringify(norm));
    const inj = a.diagnosis.statements.find((s: { code: string }) => s.code === "INJAS");
    inj.call = "likely";
    renderIn("me", <ReadingView analysis={A(a)} title="Test" />);
    expect(screen.getByRole("alert").textContent).toMatch(/call 112/);
  });

  it("shows no emergency banner for a normal reading", () => {
    renderIn("me", <ReadingView analysis={A(norm)} title="Normal ECG" />);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("<Uploader>", () => {
  const choose = (names: string[]) => {
    const input = screen.getByLabelText("Choose ECG files") as HTMLInputElement;
    fireEvent.change(input, { target: { files: names.map((n) => new File(["1,2"], n)) } });
  };

  it("never sends a picture to the file reader (without a photo reader, it says where pictures go)", () => {
    const onSubmit = vi.fn();
    render(<Uploader onSubmit={onSubmit} busy={false} />);
    choose(["ecg-photo.jpg"]);
    expect(screen.getByText(/Pictures go to the photo reader/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Read this ECG" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("sends the chosen files with a sampling rate when asked for one", () => {
    const onSubmit = vi.fn();
    render(<Uploader onSubmit={onSubmit} busy={false} askRate rateMessage="The file does not say its sampling rate." />);
    choose(["rec.csv"]);
    expect(screen.getByText("The file does not say its sampling rate.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Sampling rate (Hz)"), { target: { value: "250" } });
    fireEvent.click(screen.getByRole("button", { name: "Read this ECG" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].fs).toBe(250);
    expect(onSubmit.mock.calls[0][0].files[0].name).toBe("rec.csv");
  });

  it("refuses a nonsense sampling rate", () => {
    render(<Uploader onSubmit={vi.fn()} busy={false} askRate />);
    choose(["rec.csv"]);
    fireEvent.change(screen.getByLabelText("Sampling rate (Hz)"), { target: { value: "-5" } });
    expect(screen.getByText(/A positive number/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Read this ECG" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("upload screen in other lenses and Hinglish", () => {
  const choose = (names: string[]) => {
    const input = screen.getByLabelText(/Choose ECG files|ECG files chunein/) as HTMLInputElement;
    fireEvent.change(input, { target: { files: names.map((n) => new File(["1,2"], n)) } });
  };

  it("says everything on the uploader in Hinglish, file names untouched", () => {
    renderIn("me", <Uploader onSubmit={vi.fn()} busy={false} />, "hinglish");
    expect(screen.getByText("ECG files yahan chhodein")).toBeTruthy();
    choose(["notes.docx"]);
    expect(screen.getByRole("alert").textContent).toMatch(/notes\.docx: yeh format reader nahi leta/);
  });

  it("chooses units with a designed control, not a browser dropdown", () => {
    const onSubmit = vi.fn();
    render(<Uploader onSubmit={onSubmit} busy={false} />);
    fireEvent.click(screen.getByRole("button", { name: /sampling rate or units/ }));
    expect(document.querySelector("select")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "µV" }));
    choose(["rec.csv"]);
    fireEvent.click(screen.getByRole("button", { name: "Read this ECG" }));
    expect(onSubmit.mock.calls[0][0].units).toBe("uV");
  });

  it("gives each demo a plain line in Me, its code in Clinician", () => {
    const list = samples as unknown as Sample[];
    renderIn("me", <DemoPicker samples={list} onPick={vi.fn()} />);
    expect(screen.getByText(/The upper chambers seem to be quivering/)).toBeTruthy();
    expect(screen.queryByText("AFIB")).toBeNull();
    cleanup();
    renderIn("clinician", <DemoPicker samples={list} onPick={vi.fn()} />);
    expect(screen.getByText("AFIB")).toBeTruthy();
    expect(screen.queryByText(/quivering/)).toBeNull();
  });

  it("translates error advice but shows the server's own words as written", () => {
    renderIn("me", <ErrorState error={new ApiError("invalid", "No ECG leads were found in the file.")} />, "hinglish");
    expect(screen.getByText("Yeh file padhi nahi ja saki")).toBeTruthy();
    expect(screen.getByText(/Server ne kaha: No ECG leads were found in the file\./)).toBeTruthy();
  });
});


describe("a refused recording", () => {
  it("gives no heart rate at the top: the signal it would come from couldn't be read", () => {
    const { container } = renderIn("me", <ReadingView analysis={A(refused)} title="noisy.csv" />);
    expect(container.querySelector(".rd-bpm")).toBeNull();
    expect(container.querySelector(".cs-heart")).toBeNull();
  });
  it("draws no conclusion from noise: no beat, measurements, measured findings or doctor's questions", () => {
    const noise = { ...A(refused), measurements: { ...A(norm).measurements, qrs_ms: -292, check: ["qrs_ms"] }, measured_findings: [{ code: "1AVB", name: "First-degree AV block", value: "PR 314 ms", definition: "x" }] } as unknown as Analysis;
    const { container } = renderIn("clinician", <ReadingView analysis={noise} title="noisy.csv" />);
    expect(container.querySelector("#beat")).toBeNull();
    expect(container.querySelector(".rd-nums")).toBeNull();
    expect(screen.queryByText("First-degree AV block")).toBeNull();
    expect(screen.queryByTestId("appointment-card")).toBeNull();
    expect(container.textContent).not.toContain("292");
  });
});

it("an impossible measurement is never shown as a number, on any reading", () => {
  const odd = { ...A(norm), measurements: { ...A(norm).measurements, qrs_ms: -292, check: ["qrs_ms"] } } as Analysis;
  const { container } = renderIn("me", <ReadingView analysis={odd} title="odd.csv" />);
  const qrs = container.querySelector('[data-k="qrs"]')!;
  expect(qrs.textContent).toContain("Not clear enough");
  expect(qrs.textContent).not.toMatch(/292|usual range/);
  expect(container.textContent).not.toContain("qrs_ms");
});
