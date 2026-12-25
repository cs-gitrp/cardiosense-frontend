import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { memoryBackend } from "@/lib/keep/backend";
import { setKeepStore } from "@/lib/keep/client";
import { KeepStore } from "@/lib/keep/store";
import fixture from "@/lib/watch/fixtures/trends.json";
import { summarizeStrip } from "@/lib/watch/strip";
import { labelSentence, lengthWords, readersSentence, ticks, trendsOf } from "@/lib/watch/trends";
import type { StripMeta, WatchStrip } from "@/lib/watch/types";
import { Trends } from "./Trends";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

// ten made-up strips and what the API's own trends() said about them
const STRIPS = fixture.strips as unknown as WatchStrip[], API = fixture.trends;
const meta = (s: WatchStrip): StripMeta => summarizeStrip(s, { id: s.file.replace(".csv", ""), profileId: "self", savedAt: "2026-12-20T10:00:00Z", beatTest: null });
const all = STRIPS.map(meta);
const change = (id: string, afib: "likely" | "unlikely" | "can't tell" | null) => all.map((m) => (m.id === id ? { ...m, rhythm: { ...m.rhythm, afib } } : m));

beforeEach(() => { push.mockReset(); setKeepStore(new KeepStore(memoryBackend())); });
afterEach(() => { cleanup(); setKeepStore(null); });

it("says what the API's trends says about the same strips", () => {
  const t = trendsOf(all)!;
  expect(t.points).toHaveLength(API.strips);
  expect(t.undated).toBe(API.span.strips_without_a_date);
  expect([t.from, t.to]).toEqual([Date.parse(API.span.first), Date.parse(API.span.last)]);
  expect(t.seconds).toBe(API.recorded_seconds);
  expect(t.rate).toEqual({ median: API.heart_rate.median_bpm, lowest: API.heart_rate.lowest_bpm, highest: API.heart_rate.highest_bpm });
  expect(t.points.flatMap((p) => (p.avg == null ? [] : [p.avg]))).toEqual(API.heart_rate.per_strip.map((r) => r.bpm));
  expect(t.differ.map((p) => `${p.id}.csv`).reverse()).toEqual(API.disagreements.map((d) => d.file));
  expect(t.points.filter((p) => p.extra).length).toBe(API.extra_beats.strips_with_any);
  expect(t.noisy).toBe(API.hard_to_read.strips);
  expect(API.limits).toHaveLength(3);   // the page prints three; a fourth from the API needs a place here
  expect(trendsOf(all.slice(0, 1))).toBeNull();
});

it("never calls a reader that gave no answer a disagreement", () => {
  const t = trendsOf(all)!;
  expect(t.points.find((p) => p.id === "s9")).toMatchObject({ watch: "af", ours: null, differ: false });   // can't tell, and the API agrees
  expect(trendsOf(change("s1", "can't tell"))!.differ.map((p) => p.id)).toEqual(["s3"]);
  expect(trendsOf(change("s1", null))!.differ.map((p) => p.id)).toEqual(["s3"]);
  expect(trendsOf(all)!.points.find((p) => p.id === "s5")!.differ).toBe(false);   // the watch said inconclusive
});

it("counts a strip with no date and never gives it one", () => {
  const t = trendsOf(all)!;
  expect(t.dated.map((p) => p.id)).not.toContain("s6");
  expect(t.points[t.points.length - 1]).toMatchObject({ id: "s6", at: null });
});

it("puts it in words", () => {
  const t = trendsOf(all)!;
  expect(labelSentence(t)).toBe("The watch said sinus rhythm on 5, possible atrial fibrillation on 3, inconclusive on 1 and a poor recording on 1.");
  expect(readersSentence(t)).toBe("Both gave an answer about atrial fibrillation on 5 strips, and they agreed on 3. On 3 more, the watch gave an answer and CardioSense didn’t.");
  expect(readersSentence(trendsOf(all.filter((m) => m.labelKind === "inconclusive" || m.labelKind === "poor_recording"))!)).toMatch(/^There is no strip yet/);
  expect([lengthWords(60), lengthWords(210), lengthWords(9000)]).toEqual(["60 seconds", "3.5 minutes", "2.5 hours"]);
  expect(ticks(45, 115, 3)).toEqual([50, 75, 100]);
});

it("shows each disagreement with both answers and opens its strip", () => {
  render(<Trends strips={all} />);
  const rows = screen.getAllByTestId("disagreement");
  expect(rows).toHaveLength(2);                                         // newest first
  expect(rows[0].textContent).toContain("“Sinus Rhythm”");
  expect(rows[0].textContent).toContain("Atrial fibrillation likely");
  expect(rows[1].textContent).toContain("“Atrial Fibrillation”");
  expect(rows[1].textContent).toContain("Atrial fibrillation unlikely");
  expect(within(rows[0]).getByRole("link").getAttribute("href")).toBe("/my-heart/watch/s/s3");
  expect(screen.getByText(/nothing here is a rate per day/)).toBeTruthy();
  expect(screen.queryByText(/mostly noise, so neither answer/)).toBeNull();
  cleanup();
  render(<Trends strips={all.map((m) => (m.id === "s3" ? { ...m, noise: "mostly noisy" } : m))} />);
  expect(screen.getByText(/mostly noise, so neither answer/)).toBeTruthy();
  cleanup();
  render(<Trends strips={all.filter((m) => !["s1", "s3"].includes(m.id))} />);
  expect(screen.queryByTestId("disagreement")).toBeNull();
  expect(screen.getByText(/they agreed every time/)).toBeTruthy();
});

it("steps through the strips, and lists every number in the table with the undated one last", () => {
  render(<Trends strips={all} />);
  const reader = screen.getByRole("group", { name: "The strip pointed at" });
  expect(reader.textContent).toContain("9 of 9");
  expect(screen.getByRole("button", { name: "Later strip" }).hasAttribute("disabled")).toBe(true);
  for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole("button", { name: "Earlier strip" }));
  expect(reader.textContent).toContain("6 of 9");
  expect(reader.textContent).toContain("3 extra beats: 3 upper, 0 lower");
  expect(within(reader).getByRole("link").getAttribute("href")).toBe("/my-heart/watch/s/s1");
  fireEvent.click(screen.getByRole("button", { name: "Show as a table" }));
  const rows = screen.getAllByRole("row");
  expect(rows).toHaveLength(11);
  expect(rows[1].textContent).toContain("They disagree");
  expect(rows[10].textContent).toContain("No date, saved 20 Dec 2026");
  expect(screen.getByText(/nothing here is a rate per day/)).toBeTruthy();   // the limits stay with the table too
});
