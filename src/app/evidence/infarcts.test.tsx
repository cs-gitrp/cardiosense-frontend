import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import proof from "@/lib/cardiosense/hood/data/proof.json";
import { Infarcts, columns, kick } from "./Infarcts";

const D = proof.infarcts;
beforeEach(() => { vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} })); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("the infarcts it raises", () => {
  it("the three groups are the whole set, and nothing is counted twice", () => {
    expect(D.named + D.unsettled + D.quiet).toBe(D.n);
    expect(D.nudged).toBeLessThan(D.others * 0.05);   // the bar the rule had to stay under
  });

  it("prints the result file's numbers, the ones it missed too", () => {
    render(<Infarcts />);
    const text = document.body.textContent!;
    for (const s of [`${D.named + D.unsettled}`, `of ${D.n} raised`, `${D.quiet} silent`, "call 112", `${D.nudged} got`, `${D.miscalled} a likely call`, "most of its infarcts are old ones", "third version"]) expect(text).toContain(s);
  });

  it("the switch takes the can't-tells away and says what that costs", () => {
    render(<Infarcts />);
    fireEvent.click(screen.getByRole("radio", { name: "Only when certain" }));
    expect(document.querySelector(".inf-n")!.textContent).toContain(`${D.named} of ${D.n} raised`);
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain(`${D.n - D.named} are flat`);
    fireEvent.click(screen.getByRole("radio", { name: "The CardioSense way" }));
    expect(document.querySelector(".inf-n")!.textContent).toContain(`${D.named + D.unsettled} of ${D.n} raised`);
  });

  it("every strip has room on a wide sheet and a narrow one, and a beat ends at its own height", () => {
    for (const [w, h] of [[900, 520], [366, 330], [300, 330]]) { const c = columns(D.n, w, h); expect(c * Math.ceil(D.n / c)).toBeGreaterThanOrEqual(D.n); expect(w / c).toBeGreaterThan(14); }
    expect([kick(0), kick(1), kick(2)]).toEqual([0, 1, 1]);
    expect(Math.max(...Array.from({ length: 50 }, (_, i) => kick(i / 50)))).toBeGreaterThan(1.05);
  });
});
