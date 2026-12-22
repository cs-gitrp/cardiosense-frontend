import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import crbbb from "@/lib/cardiosense/fixtures/crbbb_criteria.json";
import refused from "@/lib/cardiosense/fixtures/refused.json";
import type { Analysis } from "@/lib/cardiosense/types";
import { lessonOf } from "@/lib/cardiosense/lesson";
import { OwnLesson } from "./OwnLesson";

afterEach(cleanup);
const A = crbbb as unknown as Analysis;

it("teaches with the reading's own numbers and asks about the person's own QRS", () => {
  const l = lessonOf(A, "II", true)!;
  expect(l.steps.map((s) => s.key)).toEqual(["beat", "p", "pr", "qrs", "stt", "qt"]);
  const qrs = l.steps.find((s) => s.key === "qrs")!.number!;
  expect(qrs.value).toBe(String(Math.round(A.measurements.qrs_ms!)));
  const range = l.questions.find((q) => q.key === "range")!;
  expect(range.ask).toContain(`Your QRS was ${qrs.value} ms`);
  expect(range.answer).toBe(qrs.outside ? 1 : 0);
  expect(l.questions).toHaveLength(3);
});

it("never shows a number the reading doubts, and gives a refused reading no lesson", () => {
  const doubted = { ...A, measurements: { ...A.measurements, check: ["qrs_ms", "pr_ms"] } } as Analysis;
  const l = lessonOf(doubted, "II", true)!;
  expect(l.steps.find((s) => s.key === "qrs")!.number).toBeUndefined();
  expect(l.steps.find((s) => s.key === "qrs")!.missing).toMatch(/Not clear enough/);
  expect(l.questions.find((q) => q.key === "range")!.ask).toMatch(/^Your heart rate was/);
  expect(lessonOf(refused as unknown as Analysis, "II", true)).toBeNull();
  expect(lessonOf({ ...A, measurements: { ok: false } } as Analysis, "II", true)).toBeNull();
});

it("says there is no P wave instead of shading one that wasn't measured", () => {
  const l = lessonOf(A, "II", false)!;
  expect(l.steps[1]).toMatchObject({ shade: [], missing: expect.stringMatching(/No clear P wave/) });
  expect(l.questions[0]).toMatchObject({ bands: ["qrs", "st", "t"], answer: 0 });
});

it("runs: steps on the beat, an answer must be given before moving on, then the score", () => {
  render(<OwnLesson analysis={A} />);
  fireEvent.click(screen.getByRole("button", { name: "Start" }));
  expect(screen.getByText("Step 1 of 6")).toBeTruthy();
  for (let k = 0; k < 5; k++) fireEvent.click(screen.getByRole("button", { name: "Next" }));
  fireEvent.click(screen.getByRole("button", { name: "On to the questions" }));
  expect(screen.getByText("Question 1 of 3")).toBeTruthy();
  const next = () => screen.getByRole("button", { name: /^(Next|See how you did)$/ }) as HTMLButtonElement;
  expect(next().disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "1" }));
  expect(screen.getByText("Not quite.")).toBeTruthy();
  fireEvent.click(next());
  fireEvent.click(screen.getAllByRole("button", { name: /^(Inside|Outside)$/ })[0]);
  fireEvent.click(next());
  fireEvent.click(screen.getByRole("button", { name: "It gets shorter" }));
  expect(screen.getByText("Right.")).toBeTruthy();
  fireEvent.click(next());
  expect(screen.getByText(/of 3 right$/)).toBeTruthy();
});
