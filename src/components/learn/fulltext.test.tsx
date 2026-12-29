import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FULL } from "@/lib/cardiosense/findings/full";
import { findingFor } from "@/lib/cardiosense/findings";
import { PREVALENCE } from "@/lib/cardiosense/findings/atlas";
import { FullText } from "./FullText";

afterEach(cleanup);
const top25 = Object.entries(PREVALENCE.statements).sort((a, b) => a[1].rank - b[1].rank).slice(0, 25).map(([c]) => c);

describe("the atlas in full", () => {
  it("covers the 25 statements written most often and the one with a scene of its own, each a finding in the atlas", () => {
    expect(Object.keys(FULL).sort()).toEqual([...top25, "2AVB"].sort());
    for (const c of top25) expect(findingFor(c), c).toBeTruthy();
  });

  it("gives every page an explanation, next steps and three answerable questions", () => {
    for (const [c, f] of Object.entries(FULL)) {
      expect(f.about.length, c).toBeGreaterThanOrEqual(2);
      expect(f.next.length, c).toBeGreaterThanOrEqual(1);
      expect(f.quiz, c).toHaveLength(3);
      for (const q of f.quiz) {
        expect(q.answer, `${c}: ${q.ask}`).toBeLessThan(q.options.length);
        expect(new Set(q.options).size, `${c}: ${q.ask}`).toBe(q.options.length);
      }
    }
  });

  it("names no doses, sends every 'see a doctor soon' page with an emergency line, and never tells a reader what they have", () => {
    const text = (c: string) => [...FULL[c].about, ...FULL[c].next, ...FULL[c].quiz.flatMap((q) => [q.ask, ...q.options, q.why])].join(" ");
    for (const c of Object.keys(FULL)) {
      expect(text(c), c).not.toMatch(/\b\d+\s?(mg|mcg|µg|ml)\b/i);
      expect(text(c), c).not.toMatch(/\byou have (a|an)\b/i);
      if (findingFor(c)!.care === "soon" || findingFor(c)!.care === "urgent") expect(text(c), c).toMatch(/112/);
    }
  });

  it("says where it comes from, and never that a doctor reviewed it", () => {
    render(<FullText code="AFIB" />);
    expect(screen.getByText(/Written by CardioSense from the sources below/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/(reviewed|checked|approved|read|verified) by (a |our )?(clinician|doctor|cardiologist|physician)/i);
    expect(screen.getByRole("heading", { name: "What usually happens next" })).toBeTruthy();
  });

  it("checks answers one at a time, explains each, and counts at the end", () => {
    render(<FullText code="AFIB" />);
    fireEvent.click(screen.getByRole("button", { name: "Clear P waves" }));
    expect(screen.getByText("Right.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "A broken rib" }));
    expect(screen.getByText("Not quite.")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    expect(screen.getByRole("status").textContent).toMatch(/^2 of 3 right/);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.queryByText("Right.")).toBeNull();
  });

  it("shows nothing for a statement not written yet", () => {
    const { container } = render(<FullText code="WPW" />);
    expect(container.innerHTML).toBe("");
  });
});
