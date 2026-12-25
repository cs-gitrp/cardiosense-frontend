import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Part } from "@/components/system/Part";
import guide from "./guide.fixture.json";
import image from "./image.fixture.json";
import { GuideChecks } from "./GuideChecks";
import { PhotoChecks } from "./PhotoChecks";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const serve = (body: unknown, status = 200) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));

it("CardioBot: every check with its interval, the widest stated in words, and how many answers a model wrote", async () => {
  serve(guide);
  render(<GuideChecks />);
  await screen.findByRole("heading", { name: "CardioBot, checked question by question" });
  const text = document.body.textContent!;
  expect(text).toContain("on 21 Dec 2026 and scored by fixed rules");
  for (const c of guide.checks) {
    expect(screen.getByText(c.asked)).toBeTruthy();
    expect(text).toContain(`${c.k} of ${c.n}`);
  }
  const a = guide.answers;
  expect(text).toContain(`${a.from_a_model} of the answers came from a model (${a.accepted_first_try} accepted first time, ${a.accepted_after_a_retry} after a retry, ${a.fell_back_to_a_written_answer} fell back`);
  expect(text).toContain(`the other ${a.the_rest_were_written_answers} were written answers`);
  const widest = guide.checks.reduce((m, x) => (x.ci95[0] < m.ci95[0] ? x : m));
  expect(text).toContain(`could be as low as ${Math.floor(widest.ci95[0] * 100)} in 100`);
  for (const l of guide.limits) expect(screen.getByText(l)).toBeTruthy();
});

it("photo reading: medians with their quartiles, the four-per-kind caveat, refusals and the untested cut-offs", async () => {
  serve(image);
  render(<PhotoChecks />);
  await screen.findByRole("heading", { name: "Reading a photo of an ECG" });
  const text = document.body.textContent!;
  const d0 = image.by_source.D0.variants.all.snr_db;
  expect(text).toContain(`a quarter below ${d0.q25.toFixed(1)} dB, a quarter above ${d0.q75.toFixed(1)} dB`);
  expect(text).toContain(image.end_to_end.caveat);
  expect(text).toContain(image.refuses.provisional);
  // a heading row per set, then every variant (same-named captures kept apart), then "all together"
  const variants = Object.values(image.by_source).reduce((n, v) => n + Object.keys(v.variants).length, 0);
  expect(screen.getAllByRole("row").length).toBe(1 + Object.keys(image.end_to_end.by_kind).length + 1 + Object.keys(image.by_source).length + variants);
  expect(screen.getAllByText(/^Clean render/).length).toBeGreaterThanOrEqual(2);
  expect(screen.getByText("Clean render, another capture")).toBeTruthy();
  expect(text).toMatch(/a phone photo scored 2\.8 dB in set D0 but −3\.6 dB in set D1/);
  expect(text).toContain("0 dB is what drawing nothing at all would score");
  expect(text).toContain("Phone photo was the hardest kind of picture: a typical one scored 0.0 dB.");
  expect(text).toContain("Measured on 16 Dec 2026");
});

it("photo reading: draws what happened with ordinary photographs, and prints only words as words", async () => {
  const { provisional: _, ...refuses } = image.refuses;
  const measured = { measured: true, n: 200, refused: 200, run_on: "2026-12-25T12:04:14+00:00", not_claimed: "Everyday photographs are not an adversary.", by_code: { not_ecg: 184 } };
  serve({ ...image, refuses: { ...refuses, measured_on_ordinary_photos: measured, something_new: { a: 1 } } });
  render(<PhotoChecks />);
  expect(await screen.findByText("Shown 200 ordinary photographs, it refused every one")).toBeTruthy();
  expect(document.body.textContent).toContain("on 25 Dec 2026. Everyday photographs are not an adversary.");
  expect(document.body.textContent).not.toContain("something new");
});

it("a part that can't be drawn says so and leaves the rest of the page up", () => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  const Bad = () => <p>{{ a: 1 } as unknown as string}</p>;
  render(<><Part name="The photo reading results" at="photos"><Bad /></Part><p>next section</p></>);
  expect(document.getElementById("photos")!.textContent).toContain("The photo reading results can’t be shown right now");
  expect(screen.getByText("next section")).toBeTruthy();
  quiet.mockRestore();
});

it("says the numbers are not loaded on this server, rather than implying they were never measured", async () => {
  serve({ detail: "no results" }, 503);
  render(<><GuideChecks /><PhotoChecks /></>);
  expect(await screen.findByText(/results of CardioBot.s question set are not loaded on this server/)).toBeTruthy();
  expect(await screen.findByText(/photo-reading results are not loaded on this server/)).toBeTruthy();
});
