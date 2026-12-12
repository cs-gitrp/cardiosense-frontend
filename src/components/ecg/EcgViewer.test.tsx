import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { EcgViewer } from "./EcgViewer";
import { STANDARD_LEADS } from "./leads";
import type { EcgData, EcgViewerHandle } from "./types";

afterEach(cleanup);

function data(missing: string[] = [], n = 5000, leads: string[] = [...STANDARD_LEADS]): EcgData {
  return {
    fs: 500,
    leads,
    signal: Array.from({ length: n }, (_, i) => leads.map((l) => (missing.includes(l) ? null : Math.sin(i / 25)))),
  };
}

const pressed = (name: RegExp | string) => screen.getByRole("button", { name }).getAttribute("aria-pressed");

describe("<EcgViewer>", () => {
  it("describes the record on the canvas", () => {
    render(<EcgViewer data={data(["V5"])} title="Test record" />);
    const img = screen.getByRole("img");
    const label = img.getAttribute("aria-label")!;
    expect(label).toContain("Test record.");
    expect(label).toContain("11 of 12 standard leads recorded");
    expect(label).toContain("Not recorded: V5.");
    expect(label).toContain("3 by 4 with a rhythm strip");
    expect(screen.getByText(/V5 not recorded/)).toBeTruthy();
  });

  it("shows a clear message for empty or invalid data", () => {
    const { rerender } = render(<EcgViewer data={{ fs: 500, leads: ["I"], signal: [] }} />);
    expect(screen.getByRole("status").textContent).toContain("No ECG to show");
    rerender(<EcgViewer data={{ fs: 0, leads: ["I"], signal: [[1]] }} />);
    expect(screen.getByRole("status").textContent).toContain("sampling rate");
    rerender(<EcgViewer data={null} />);
    expect(screen.getByRole("status").textContent).toContain("No recording was provided");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("has labelled buttons for every control and switches layout, speed and gain", () => {
    render(<EcgViewer data={data()} />);
    expect(pressed(/3 by 4 layout/)).toBe("true");
    expect(pressed("25 millimetres per second")).toBe("true");
    expect(pressed("10 millimetres per millivolt")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: /12 by 1 layout/ }));
    expect(pressed(/12 by 1 layout/)).toBe("true");
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain("12 by 1");
    fireEvent.click(screen.getByRole("button", { name: "50 millimetres per second" }));
    fireEvent.click(screen.getByRole("button", { name: "20 millimetres per millivolt" }));
    const label = screen.getByRole("img").getAttribute("aria-label")!;
    expect(label).toContain("50 millimetres per second, 20 millimetres per millivolt");
    for (const name of ["Zoom in", "Zoom out", /Reset view/, /Calipers/, /Move/]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
  });

  it("single-lead view lets you pick any lead and marks missing ones", () => {
    render(<EcgViewer data={data(["V2"])} defaultLayout="single" />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain("single lead, II");
    expect(screen.getByRole("button", { name: "Lead V2, not recorded" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Lead V6" }));
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain("single lead, V6");
  });

  it("keyboard: M toggles calipers, Enter sets both ends, Escape clears", () => {
    render(<EcgViewer data={data()} />);
    const paper = screen.getByRole("group", { name: /interactive paper/ });
    expect(paper.getAttribute("tabindex")).toBe("0");
    act(() => paper.focus());
    fireEvent.keyDown(paper, { key: "m" });
    expect(pressed(/Calipers/)).toBe("true");
    fireEvent.keyDown(paper, { key: "Enter" });
    for (let i = 0; i < 20; i++) fireEvent.keyDown(paper, { key: "ArrowRight" });
    fireEvent.keyDown(paper, { key: "Enter" });
    // 20 mm at 25 mm/s = 800 ms.
    expect(screen.getByRole("group", { name: "Caliper measurement" }).textContent).toContain("800 ms");
    expect(screen.getByRole("group", { name: "Caliper measurement" }).textContent).toContain("75 bpm");
    fireEvent.keyDown(paper, { key: "Escape" });
    expect(screen.getByRole("group", { name: "Caliper measurement" }).textContent).not.toContain("800 ms");
    fireEvent.keyDown(paper, { key: "M" });
    expect(pressed(/Move/)).toBe("true");
  });

  it("attribution overlay: toggle and legend only when attributions are given", () => {
    const d = data();
    const { rerender } = render(<EcgViewer data={d} />);
    expect(screen.queryByRole("button", { name: "Highlight" })).toBeNull();
    const values = Array.from({ length: 5000 }, (_, i) => (i % 400 < 20 ? 2 : 0));
    rerender(<EcgViewer data={d} attributions={[{ lead: "V2", values }, { lead: "V9", values }]} attributionLabel="Model focus" />);
    expect(pressed("Highlight")).toBe("true");
    expect(screen.getByText("Model focus")).toBeTruthy();
    expect(screen.getByText(/Not shown: V9 \(lead not in this record\)/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Highlight" }));
    expect(pressed("Highlight")).toBe("false");
    expect(screen.queryByText("Model focus")).toBeNull();
  });

  it("a record without standard lead names falls back from 3x4", () => {
    render(<EcgViewer data={data([], 1000, ["ch1", "ch2"])} />);
    expect(screen.getByText(/needs at least one recorded standard lead/)).toBeTruthy();
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain("12 by 1");
  });

  it("does not show a blank 3x4 sheet when no standard lead has a trace, and names leads 3x4 leaves out", () => {
    const { unmount } = render(<EcgViewer data={data(["V1"], 1000, ["MLII", "V1"])} />);
    expect(screen.getByText(/needs at least one recorded standard lead/)).toBeTruthy();
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain("12 by 1");
    unmount();
    render(<EcgViewer data={data([], 1000, ["II", "V1", "MLII"])} />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain("3 by 4");
    expect(screen.getByText(/MLII is in the 12 by 1 and single-lead views/)).toBeTruthy();
  });

  it("keeps the view and calipers when a parent passes the same record in a new wrapper", () => {
    const d = data();
    const { rerender } = render(<EcgViewer data={d} />);
    const paper = screen.getByRole("group", { name: /interactive paper/ });
    fireEvent.keyDown(paper, { key: "m" });
    expect(screen.getByText(/Calipers on\. Arrow keys move a cursor/)).toBeTruthy();
    fireEvent.keyDown(paper, { key: "Enter" });
    for (let i = 0; i < 20; i++) fireEvent.keyDown(paper, { key: "ArrowRight" });
    fireEvent.keyDown(paper, { key: "Enter" });
    const readout = () => screen.getByRole("group", { name: "Caliper measurement" }).textContent;
    expect(readout()).toContain("800 ms");
    rerender(<EcgViewer data={{ ...d }} />);
    expect(readout()).toContain("800 ms");
    rerender(<EcgViewer data={{ ...d, signal: d.signal.slice(0, 4000) }} />);
    expect(readout()).not.toContain("800 ms");
  });

  it("exportPng rejects clearly when the browser cannot draw", async () => {
    const ref = createRef<EcgViewerHandle>();
    render(<EcgViewer ref={ref} data={data()} />);
    await expect(ref.current!.exportPng()).rejects.toThrow(/cannot draw/);
    const empty = createRef<EcgViewerHandle>();
    cleanup();
    render(<EcgViewer ref={empty} data={{ fs: 500, leads: ["I"], signal: [] }} />);
    await expect(empty.current!.exportPng()).rejects.toThrow(/no ECG/);
  });
});
