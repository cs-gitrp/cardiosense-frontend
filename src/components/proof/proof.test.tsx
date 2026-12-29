import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import proof from "@/lib/cardiosense/hood/data/proof.json";
import macro from "@/lib/cardiosense/hood/data/external-macro.json";
import age from "@/components/age/data.json";
import { fit } from "./crowd";
import { Proof, sceneAt } from "./Proof";
import { SCENES, scenesFrom } from "./scenes";
import { CAP, layout, spacing, spine, stacked, stipple, wrongOnes } from "./stipple";

afterEach(cleanup);
const blob = (w: number, h: number, inside: (x: number, y: number) => boolean) => { const m = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x, y)) m[y * w + x] = 1; return m; };

describe("one dot is one test", () => {
  const w = 300, h = 160, ring = blob(w, h, (x, y) => { const d = Math.hypot(x - 90, y - 80); return (d < 70 && d > 40) || (x > 200 && x < 240 && y > 10 && y < 150); });
  it("draws exactly as many dots as there were tests, every one inside the number", () => {
    for (const n of [1, 36, 200, 1724, 7000, 25000]) {
      const p = stipple(ring, w, h, n, 3); let off = 0;
      for (let i = 0; i < n; i++) if (!ring[Math.floor(p[2 * i + 1]) * w + Math.floor(p[2 * i])]) off++;
      expect(p.length).toBe(2 * n); expect(off, `${n} dots`).toBeLessThanOrEqual(n * 0.01);
    }
  });
  it("covers the whole shape, not a corner of it", () => {
    const p = stipple(ring, w, h, 200, 3), right = Array.from({ length: 200 }, (_, i) => p[2 * i]).filter((x) => x > 195).length;
    const share = ring.reduce((a, v, i) => a + (v && i % w > 195 ? 1 : 0), 0) / ring.reduce((a, v) => a + v, 0);
    expect(Math.abs(right / 200 - share)).toBeLessThan(0.03);
  });
  it("marks exactly the wrong ones, the same ones every time", () => {
    for (const s of SCENES) if (s.wrong !== null) expect(wrongOnes(s.n, s.wrong).reduce((a, v) => a + v, 0), s.id).toBe(s.wrong);
    expect(wrongOnes(500, 20)).toEqual(wrongOnes(500, 20));
    expect(wrongOnes(5, 9).reduce((a, v) => a + v, 0)).toBe(5);
  });
  it("a small crowd stands in single file down the middle of the stroke, without touching", () => {
    const line = spine(ring, w, h), p = stipple(line, w, h, 24, 1);
    for (let i = 0; i < 24; i++) { const x = p[2 * i], y = p[2 * i + 1], d = Math.hypot(x - 90, y - 80); expect(x > 195 ? Math.abs(x - 220) < 9 : Math.abs(d - 55) < 9).toBe(true); }
    expect(spacing(p)).toBeGreaterThan(12);
  });
  it("an empty stage draws nothing instead of failing", () => { expect(stipple(new Uint8Array(50), 10, 5, 4)).toEqual(new Float32Array(8)); });
});

describe("the number's place", () => {
  it("has an outline for every number on the wall, on one line and on two", () => {
    for (const s of SCENES) for (const t of [s.numeral, stacked(s.numeral)]) { const L = layout(t); expect(L.parts).toHaveLength(s.numeral.length); expect(L.width).toBeGreaterThan(500); }
    expect(() => layout("9?")).toThrow("no outline");
  });
  it("stacks on a phone and stands on one line on a desk, always inside its stage", () => {
    expect(fit("99.5%", 390, 430, 20).text).toBe("99.\n5%"); expect(fit("14,681", 390, 430, 20).text).toBe("14,\n681");
    expect(fit("99.5%", 1440, 480, 66).text).toBe("99.5%"); expect(fit("36", 390, 430, 20).text).toBe("36");
    for (const s of SCENES) for (const [w, h, pad] of [[390, 430, 20], [360, 240, 20], [820, 700, 38], [1440, 480, 66], [1920, 700, 76]]) {
      const f = fit(s.numeral, w, h, pad);
      expect(f.L.width * f.size).toBeLessThanOrEqual(w - 2 * pad + 0.01);
      expect(f.base + f.L.top * f.size).toBeGreaterThanOrEqual(0); expect(f.base + f.L.bottom * f.size).toBeLessThanOrEqual(h);
      expect(CAP * 1000 * f.size, `${s.numeral} at ${w}`).toBeGreaterThan(60);
    }
  });
});

describe("the words", () => {
  it("say what the result files say", () => {
    const [unlikely, abroad, heart, beats, likely, photos, red] = SCENES;
    expect([unlikely, abroad, heart, beats, likely, photos, red].map((s) => s.numeral)).toEqual(["99.5%", "14,681", "90.1%", "98.9%", "88%", "200", "36"]);
    expect(unlikely.line).toContain("87,330 times. It was right 86,884"); expect(unlikely.wrong).toBe(446);
    expect(abroad.line).toContain("88 to 95 times in 100"); expect(beats.line).toContain("3,221"); expect(likely.wrong).toBe(200);
    for (const s of SCENES) if (s.wrong !== null && s.numeral.endsWith("%")) expect(Math.abs((s.n - s.wrong) / s.n - parseFloat(s.numeral) / 100)).toBeLessThan(0.006);
  });
  it("agree with the other snapshots on the same page", () => {
    for (const s of proof.abroad.sites) expect(macro.sites[s.id as keyof typeof macro.sites]).toMatchObject({ n_answered: s.n, there: { auc: s.auc } });
    expect(proof.abroad.n).toBe(Object.values(macro.sites).reduce((a, s) => a + s.n_answered, 0));
    expect(proof.age.n).toBe(age.test.overall.n); expect(proof.age.right / proof.age.n).toBeCloseTo(age.test.overall.coverage, 4);
  });
  it("tell the whole story in the details: what it compares to, and where it is weaker", () => {
    const all = Object.fromEntries(SCENES.map((s) => [s.id, s.facts.flat().join(" ")]));
    expect(all.unlikely).toContain("answering no to everything would be right 96.1%"); expect(all.unlikely).toContain("call 112");
    expect(all.abroad).toContain("At home, on the same findings"); expect(all.age).toContain("84 to 87 times in 100"); expect(all.beats).toContain("19 in 100");
  });
  it("a result that got worse would show, not be hidden", () => {
    const p = structuredClone(proof); p.red.right = 34; p.red.false_alarms = 2; p.photos.told_ecg = 3; p.photos.right = 197;
    const [, , , , , photos, red] = scenesFrom(p);
    expect(red.wrong).toBe(2); expect(red.line).toContain("34 times"); expect(red.facts.flat()).toContain("2"); expect(photos.line).toContain("3 were told they hold an ECG");
  });
});

describe("the wall", () => {
  beforeEach(() => { window.scrollTo = vi.fn() as unknown as typeof window.scrollTo; });
  it("the scroll picks the number", () => {
    expect([-300, 0, 299, 301, 5000].map((g) => sceneAt(g, 600, 7))).toEqual([0, 0, 0, 1, 6]);
    expect(sceneAt(500, 0, 7)).toBe(0);
  });
  it("has every number and sentence in the page, for those who can't see the dots", () => {
    render(<Proof after="rest" />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("We counted every answer.");
    const says = screen.getAllByRole("heading", { level: 2 }); expect(says).toHaveLength(7);
    SCENES.forEach((s, i) => { expect(says[i].textContent).toBe(`${s.numeral}. ${s.head}`); expect(screen.getByText(s.line)).toBeTruthy(); });
    expect(screen.getByRole("link", { name: "All results" }).getAttribute("href")).toBe("#rest");
  });
  it("a number in the rail goes there, and so does reaching a scene's button by keyboard", () => {
    const { container } = render(<Proof after="rest" />), on = () => container.querySelector(".proof-say[data-on] h2")!.textContent;
    expect(on()).toContain("99.5%");
    fireEvent.click(screen.getByRole("button", { name: /^36:/ })); expect(on()).toContain("36"); expect(window.scrollTo).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /^36:/ }).getAttribute("aria-current")).toBe("true");
    act(() => within(container.querySelectorAll<HTMLElement>(".proof-say")[3]).getByRole("button").focus()); expect(on()).toContain("98.9%");
  });
  it("opens what a number was measured on, and closes it when the number changes", () => {
    const { container } = render(<Proof after="rest" />), first = container.querySelectorAll<HTMLElement>(".proof-say")[0], ask = within(first).getByRole("button");
    fireEvent.click(ask); const card = screen.getByRole("dialog", { name: /99\.5%/ });
    expect(card.textContent).toContain("446 of them wrong and drawn larger"); expect(card.textContent).toContain("call_accuracy.json");
    fireEvent.click(screen.getByRole("button", { name: /^88%:/ })); expect(ask.getAttribute("aria-expanded")).toBe("false");
  });
  it("the dots that are ECGs, not answers, are not counted as right", () => {
    const { container } = render(<Proof after="rest" />);
    expect(container.querySelector(".proof-top p")!.textContent).toContain("one it got wrong");
    fireEvent.click(screen.getByRole("button", { name: /^14,681:/ }));
    expect(container.querySelector(".proof-top p")!.textContent).toBe("Each dot is one ECG from a hospital it had never seen.");
    expect(container.querySelectorAll(".proof-say")[1].textContent).toContain("This number counts ECGs, not right answers.");
  });
});
