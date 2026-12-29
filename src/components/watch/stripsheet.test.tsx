import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import response from "@/lib/watch/fixtures/watch-response.json";
import type { StripMeta, WatchStrip } from "@/lib/watch/types";
import { StripSheet } from "./StripSheet";

afterEach(cleanup);
const s = (response as unknown as { strips: WatchStrip[] }).strips[1];
const meta = { id: "x", profileId: "self", day: "2026-12-20", note: null } as unknown as StripMeta;

it("puts the whole strip on paper in 10-second rows at true scale, with every extra beat marked", () => {
  const { container } = render(<StripSheet meta={meta} strip={s} personName="Papa" note={{ tags: ["palpitations"], text: "fluttering after tea", updatedAt: "2026-12-20T10:00:00Z" } as never} />);
  const rows = container.querySelectorAll("svg:not([data-check])");
  expect(rows).toHaveLength(3);                                         // 30 s in three rows of 10
  expect(rows[0].getAttribute("style")).toContain("width: 257mm");      // 7 mm pulse + 10 s at 25 mm/s
  expect(rows[0].querySelector("[data-cal]")?.getAttribute("d")).toBe("M0 23H1V13H6V23H7");   // 1 mV = 10 mm up, 200 ms = 5 mm across
  expect(container.querySelector("svg[data-check]")?.getAttribute("style")).toContain("width: 50mm");
  expect(container.textContent).toContain("If it measures less, the page was scaled: print at 100% (actual size).");
  const marks = Array.from(container.querySelectorAll("svg text")).map((t) => t.textContent).filter((t) => t === "S" || t === "V");
  expect(marks).toHaveLength(s.beats.counts.S + s.beats.counts.V);
  expect(screen.getByText(/The watch said:/).parentElement?.textContent).toContain(s.watch.label!);
  expect(container.textContent).toContain("A possible reason the watch could not decide: We found 5 early");
  expect(container.textContent).toContain("How it felt: palpitations, fluttering after tea");
  expect(container.textContent).toContain("Papa · Apple Watch");
  expect(container.textContent).toContain("not a medical device");
});

it("says when the file holds less signal than the recording's length, instead of implying all of it is drawn", () => {
  const short = (response as unknown as { strips: WatchStrip[] }).strips[2];
  const { container } = render(<StripSheet meta={meta} strip={short} personName="" note={null} />);
  expect(container.querySelectorAll("svg:not([data-check])")).toHaveLength(1);
  expect(container.textContent).toContain("The file holds 10 s of the 30 s recording, so that is what is drawn.");
});
