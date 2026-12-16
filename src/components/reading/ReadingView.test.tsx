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
import { Uploader } from "./Uploader";

afterEach(cleanup);
const A = (x: unknown) => x as Analysis;

describe("<ReadingView>", () => {
  it("shows a clean reading: status, model, likely calls, measurements", () => {
    render(<ReadingView analysis={A(norm)} title="Normal ECG" />);
    expect(screen.getByRole("heading", { level: 1, name: "Normal ECG" })).toBeTruthy();
    expect(screen.getByText("Read")).toBeTruthy();
    expect(screen.getByText("Full model (ECGFounder + ResNet ×5)")).toBeTruthy();
    expect(screen.getByText(/0\.938/)).toBeTruthy();
    const likely = screen.getByRole("button", { name: /Likely/ }).closest("section")!;
    expect(within(likely).getByText("Sinus rhythm")).toBeTruthy();
    expect(within(likely).getByText("Normal ECG")).toBeTruthy();
    expect(screen.getByText("Heart rate")).toBeTruthy();
    expect(screen.getByText(/Research demonstration/)).toBeTruthy();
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
    expect(screen.getByText(/No statements were read/)).toBeTruthy();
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

describe("<Uploader>", () => {
  const choose = (names: string[]) => {
    const input = screen.getByLabelText("Choose ECG files") as HTMLInputElement;
    fireEvent.change(input, { target: { files: names.map((n) => new File(["1,2"], n)) } });
  };

  it("says photos are planned when someone picks one, and won't send it", () => {
    const onSubmit = vi.fn();
    render(<Uploader onSubmit={onSubmit} busy={false} />);
    choose(["ecg-photo.jpg"]);
    expect(screen.getByText("Planned")).toBeTruthy();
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
