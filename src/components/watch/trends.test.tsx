import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { StripMeta } from "@/lib/watch/types";
import { labelSentence, stripTime, ticks, trendsOf } from "@/lib/watch/trends";
import { Trends } from "./Trends";

afterEach(cleanup);
const strip = (id: string, recorded: string | null, day: string, avg: number, s: number, v: number, labelKind: StripMeta["labelKind"] = "sinus", typed = true) => ({
  id, profileId: "self", kind: "watch", file: `${id}.csv`, vendor: "apple", source: "csv", recorded, savedAt: "2026-12-20T10:00:00Z", day,
  label: null, labelKind, seconds: 30, counts: { N: 30, S: s, V: v }, early: s + v, typed,
  rate: { avg, min: avg - 5, max: avg + 7 }, irregular: null, noise: "clean", noisySeconds: 0,
  reason: { applies: false, rule: null, strength: null }, rhythm: { status: "ok", likely: [] }, note: null,
}) as unknown as StripMeta;
const three = [
  strip("a", "2026-11-02T08:00:00+05:30", "2026-11-02", 64, 0, 1),
  strip("b", null, "2026-11-20", 71, 2, 1, "inconclusive"),
  strip("c", "2026-12-15T21:30:00+05:30", "2026-12-15", 88, 3, 0, "af"),
];

it("puts every strip on one time line, newest last, with its extra beats a minute", () => {
  expect(trendsOf(three.slice(0, 2))).toBeNull();                       // fewer than three: no trend to draw
  const t = trendsOf([three[2], three[0], three[1]])!;
  expect(t.points.map((p) => p.id)).toEqual(["a", "b", "c"]);
  expect(t.points[1].at).toBe(stripTime({ recorded: null, day: "2026-11-20" }));   // no time: noon of its day
  expect(t.points[0].extraPerMin).toBeCloseTo(2, 6);                    // 1 extra beat in 30 s
  expect(trendsOf([...three.slice(0, 2), strip("d", null, "2026-12-01", 70, 0, 0, "sinus", false)])!.points[2].extraPerMin).toBeNull();
  expect(labelSentence(t)).toBe("Of 3 strips, the watch said sinus rhythm on 1, inconclusive on 1 and possible atrial fibrillation on 1.");
  expect(ticks(45, 115, 3)).toEqual([50, 75, 100]);                    // inside the range, a natural step
  expect(ticks(0, 2.2, 3)).toEqual([0, 1, 2]);
});

it("draws the two charts, says the strips are moments, and lists every number in the table view", () => {
  render(<Trends strips={three} />);
  expect(screen.getByRole("heading", { name: "Over the weeks" })).toBeTruthy();
  expect(screen.getByText(/one strip you chose to record, not a record of the whole day/)).toBeTruthy();
  expect(screen.getByRole("img", { name: /Heart rate on 3 strips/ })).toBeTruthy();
  expect(screen.getByRole("img", { name: /Extra beats a minute on 3 strips/ })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show as a table" }));
  const rows = screen.getAllByRole("row");
  expect(rows).toHaveLength(4);
  expect(rows[1].textContent).toContain("88 bpm");                     // newest first in the table
  expect(rows[1].textContent).toContain("83 to 95");
  expect(screen.getAllByRole("link", { name: "Open" })[0].getAttribute("href")).toBe("/my-heart/watch/s/c");
});
