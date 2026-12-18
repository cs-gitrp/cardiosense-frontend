import { afterEach, describe, expect, it, vi } from "vitest";
import crbbb from "../cardiosense/fixtures/crbbb_criteria.json";
import norm from "../../../public/examples/ptbxl00057_norm.json";
import { ApiError } from "../cardiosense/client";
import type { Analysis } from "../cardiosense/types";
import { buildChatBody, guideAppointment, guideChat, readingForGuide, type GuideSource } from "./client";
import { guardAnswer, readingFacts } from "./facts";
import { boundariesOf, findBeats, waveAt } from "./wave";

const A = crbbb as unknown as Analysis;
const demo: GuideSource = { kind: "demo", id: "ptbxl00172_crbbb", analysis: A };
const own: GuideSource = { kind: "reading", analysis: A };

describe("request building", () => {
  it("sends a demo by its id and nothing else of the reading", () => {
    const b = buildChatBody(demo, [], "me", "en");
    expect(b).toEqual({ reading_id: "ptbxl00172_crbbb", messages: [], lens: "me", language: "en" });
  });
  it("sends an upload or a saved reading as JSON, without its trace", () => {
    const b = buildChatBody(own, [{ role: "user", content: "What is QRS?" }], "clinician", "hinglish");
    expect(b.reading_id).toBeUndefined();
    expect(b.reading).toBeDefined();
    expect(b.reading).not.toHaveProperty("display");
    expect((b.reading as { measurements: unknown }).measurements).toEqual(A.measurements);
    expect(b.lens).toBe("clinician");
    expect(b.language).toBe("hinglish");
    expect(readingForGuide(A)).not.toHaveProperty("display");
    expect(A).toHaveProperty("display"); // the reading on the page is untouched
  });
  it("attaches the tapped wave, rounded and clamped, and trims messages to the API's limits", () => {
    const msgs = Array.from({ length: 35 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", content: ` m${i} ` }));
    msgs.push({ role: "user", content: "x".repeat(2500) }, { role: "user", content: "   " });
    const b = buildChatBody(demo, msgs, "learner", "en", { lead: "V2", t_ms: 1240.6, wave: "T" });
    expect(b.tapped).toEqual({ lead: "V2", t_ms: 1241, wave: "T" });
    expect(b.messages).toHaveLength(30);
    expect(b.messages[0].content).toBe("m6");
    expect(b.messages.at(-1)!.content).toHaveLength(2000);
    expect(buildChatBody(demo, [], "me", "en", { lead: "II", t_ms: Number.NaN, wave: "" }).tapped).toEqual({ lead: "II", t_ms: null, wave: "" });
  });
});

describe("the API calls", () => {
  afterEach(() => vi.restoreAllMocks());
  const answer = { kind: "answer", answer: "ok", citations: [], follow_up: null, chips: [], language: "en", flags: {} };
  it("posts the chat body as JSON", async () => {
    const f = vi.fn(async (_u: RequestInfo | URL, _i?: RequestInit) => new Response(JSON.stringify(answer), { status: 200 }));
    const body = buildChatBody(demo, [{ role: "user", content: "hi" }], "me", "en");
    await expect(guideChat(body, { fetchImpl: f as typeof fetch })).resolves.toMatchObject({ answer: "ok" });
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toMatch(/\/v1\/guide\/chat$/);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(body);
  });
  it("asks for appointment questions in the given language and lens", async () => {
    const f = vi.fn(async (_u: RequestInfo | URL, _i?: RequestInit) => new Response(JSON.stringify({ language: "hinglish", questions: [], note: "" })));
    await guideAppointment(own, "learner", "hinglish", { fetchImpl: f as typeof fetch });
    const sent = JSON.parse(String(f.mock.calls[0][1]?.body));
    expect(sent).toMatchObject({ lens: "learner", language: "hinglish" });
    expect(sent.reading).not.toHaveProperty("display");
    expect(String(f.mock.calls[0][0])).toMatch(/\/v1\/guide\/appointment$/);
  });
  it.each([
    [429, "rate_limited"],
    [500, "server"],
    [503, "unavailable"],
  ])("turns HTTP %i into an ApiError of kind %s", async (status, kind) => {
    const f = vi.fn(async () => new Response(JSON.stringify({ error: "nope" }), { status, headers: { "retry-after": "20" } }));
    const e = await guideChat(buildChatBody(demo, [], "me", "en"), { fetchImpl: f as unknown as typeof fetch }).catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.kind).toBe(kind);
    if (status === 429) expect(e.retryAfterSeconds).toBe(20);
  });
  it("says offline when the device is offline", async () => {
    const f = vi.fn(async () => { throw new TypeError("Failed to fetch"); });
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const e = await guideChat(buildChatBody(demo, [], "me", "en"), { fetchImpl: f as unknown as typeof fetch }).catch((x) => x);
    expect(e.kind).toBe("offline");
  });
});

describe("the locked-facts second guard", () => {
  const facts = readingFacts(A);
  it("passes the server's own answers about this reading", () => {
    const text = "Your QRS duration is 133 ms (usual under 120 ms), outside the usual range [1]. Complete right bundle branch block: the reading called it likely, with a probability of 92% [2]. If it is happening now, call 112.";
    expect(guardAnswer(text, facts)).toEqual({ ok: true, unknown: [] });
  });
  it("catches a number the reading does not have", () => {
    expect(guardAnswer("Your QRS duration is 777 ms [1].", facts)).toEqual({ ok: false, unknown: ["777"] });
    expect(guardAnswer("Aapki dhadkan 39.5 bpm hai.", facts).ok).toBe(false);
  });
  it("does not read citation markers or lead names as numbers", () => {
    expect(guardAnswer("Lead V2 and aVF [7][8].", facts).ok).toBe(true);
  });
  it("allows numbers quoted from a cited habit or finding", () => {
    const habit = "WHO advises at least 150 minutes of moderate activity a week [1].";
    expect(guardAnswer(habit, facts).ok).toBe(false);
    expect(guardAnswer(habit, readingFacts(A, { citations: [{ ref: 1, kind: "habit", id: "move" }] })).ok).toBe(true);
  });
  it("allows the tapped time", () => {
    expect(guardAnswer("At 1.24 s", readingFacts(A, { tapped: { lead: "V2", t_ms: 1240, wave: "T" } })).ok).toBe(true);
  });
});

describe("point and ask: the wave under a tap", () => {
  const d = A.display, m = A.measurements;
  it("finds every beat of a regular trace", () => {
    const beats = findBeats(d, m.rr_ms);
    // 10 s at 81 bpm: 13 or 14 beats, about one RR apart
    expect(beats.length).toBeGreaterThanOrEqual(12);
    expect(beats.length).toBeLessThanOrEqual(14);
    const gaps = beats.slice(1).map((b, i) => b - beats[i]);
    for (const g of gaps) expect(Math.abs(g - (m.rr_ms ?? 0))).toBeLessThan(120);
  });
  it("names the wave by the reading's learned boundaries", () => {
    const b = boundariesOf(m)!;
    const beats = findBeats(d, m.rr_ms);
    const r = beats[4];
    const mid = (b.qrs_on + b.qrs_off) / 2;
    const at = (rel: number) => waveAt(d, m, "V2", r - mid + rel);
    expect(at((b.qrs_on + b.qrs_off) / 2)).toBe("QRS");
    expect(at(b.t_off - 40)).toBe("T");
    expect(at(b.qrs_off + 20)).toBe("ST");
    expect(at(b.p_on! + 30)).toBe("P");
    expect(at(b.qrs_on - 10)).toBe("PR");
  });
  it("lets the server decide when it cannot tell", () => {
    expect(waveAt(d, { ...m, delineation: undefined }, "V2", 1000)).toBe("");
    expect(waveAt(null, m, "V2", 1000)).toBe("");
    const bad = { ...m, delineation: { mode: "hybrid", boundaries_ms_from_r: { qrs_on: 50, qrs_off: 10, t_off: 300 } } };
    expect(boundariesOf(bad as typeof m)).toBeNull();
  });
  it("works on a reading whose boundaries count from a different point of the beat", () => {
    const n = norm as unknown as Analysis;
    const b = boundariesOf(n.measurements)!;
    const beats = findBeats(n.display, n.measurements.rr_ms);
    expect(beats.length).toBeGreaterThan(5);
    const mid = (b.qrs_on + b.qrs_off) / 2;
    expect(waveAt(n.display, n.measurements, "II", beats[3])).toBe("QRS");
    expect(waveAt(n.display, n.measurements, "II", beats[3] - mid + b.t_off - 50)).toBe("T");
  });
});
