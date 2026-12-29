import { describe, expect, it } from "vitest";
import type { StripMeta } from "../watch/types";
import { memoryBackend } from "./backend";
import checkFile from "./experiment-check.json";
import examples from "./experiment-examples.json";
import { aboutMedicine, answerOf, blocked, cardsFor, doubts, eachFor, readExperiment, refOf, tableOf, wordsOf, type Card } from "./experiment";
import { called, groups } from "./gap";
import { KeepStore } from "./store";
import type { Experiment, ReadingMeta } from "./types";

const strip = (id: string, recorded: string | null, avg: number | null, more: Partial<StripMeta> = {}): StripMeta => ({
  id, profileId: "self", kind: "watch", file: `${id}.csv`, vendor: "Apple", source: "", recorded, savedAt: "2026-12-28T10:00:00Z",
  day: recorded?.slice(0, 10) ?? "2026-12-28", label: "Sinus Rhythm", labelKind: "sinus", seconds: 30, counts: { N: 30, S: 0, V: 0 }, early: 0, typed: true,
  rate: avg == null ? null : { avg, min: null, max: null }, irregular: null, noise: "clean", noisySeconds: 0, reason: { applies: false, rule: null, strength: null },
  rhythm: { status: "ok", likely: [], afib: "unlikely" }, note: null, bytes: 0, beatTest: null, ...more,
});
const reading = (id: string, day: string | null, hr: number | null, more: Partial<ReadingMeta> = {}, sum: Partial<ReadingMeta["summary"]> = {}): ReadingMeta => ({
  id, profileId: "self", title: id, source: { kind: "upload", name: id }, savedAt: "2026-12-28T10:00:00Z", recordedAt: day, note: null, bytes: 0,
  summary: { status: "ok", model: null, likely: [], cantTell: 0, hr, qrs: 90, qtc: 410, seconds: 10, leads: 12, ...sum }, ...more,
});
const exp = (more: Partial<Experiment> = {}): Experiment => ({
  id: "e1", profileId: "self", measure: "hr", sides: ["after coffee", "without it"], each: 5, design: "groups", createdAt: "2026-12-10T08:00:00Z", cards: {}, openedAt: null, ...more,
});
const day = (n: number, time = "09:00") => `2026-12-${String(n).padStart(2, "0")}T${time}:00+05:30`;
/** Two sides of strips, laid out: a[i] on side 0 and b[i] on side 1. */
function laid(a: number[], b: number[], over: Partial<Experiment> = {}, when: (side: 0 | 1, i: number) => string = (s, i) => day(11 + 2 * i + s)) {
  const strips = [...a.map((v, i) => strip(`a${i}`, when(0, i), v)), ...b.map((v, i) => strip(`b${i}`, when(1, i), v))];
  const cards: Experiment["cards"] = {};
  a.forEach((_, i) => { cards[refOf("strip", `a${i}`)] = 0; });
  b.forEach((_, i) => { cards[refOf("strip", `b${i}`)] = 1; });
  const e = exp({ cards, ...over });
  const t = tableOf(e, cardsFor(e, [], strips));
  return { e, t, strips };
}

describe("which readings can answer", () => {
  it("leaves out other people, noise, missing rates, refused readings, demos and examples", () => {
    const cards = cardsFor(exp(), [
      reading("mine", "2026-12-12", 70), reading("demo", "2026-12-12", 70, { source: { kind: "demo", name: "x" } }), reading("ex", "2026-12-12", 70, { source: { kind: "example" } }),
      reading("refused", "2026-12-12", 70, {}, { status: "refused" as never }), reading("doubted", "2026-12-12", null), reading("papa", "2026-12-12", 70, { profileId: "papa" }),
    ], [strip("ok", day(11), 71.6), strip("noisy", day(11), 80, { noise: "mostly noisy" }), strip("none", day(11), null), strip("papas", day(11), 70, { profileId: "papa" })]);
    expect(cards.map((c) => c.id)).toEqual(["ok", "mine"]);
    expect(cards[0]).toMatchObject({ value: 72, clock: 540, day: "2026-12-11", look: false });
  });
  it("takes QTc from 12-lead readings only", () => {
    expect(cardsFor(exp({ measure: "qtc" }), [reading("a", "2026-12-12", 70)], [strip("s", day(11), 70)]).map((c) => [c.id, c.value])).toEqual([["a", 410]]);
  });
  it("marks a recording that has something to see first", () => {
    const [a, b] = cardsFor(exp(), [reading("r", "2026-12-12", 70, {}, { likely: [{ code: "AFIB", name: "Atrial fibrillation", probability: 0.9 }] })], [strip("s", day(11), 70, { labelKind: "af" })]);
    expect([a.look, b.look]).toEqual([true, true]);
  });
});

describe("the table", () => {
  it("deals what was recorded since the question first, and keeps the older ones apart", () => {
    const strips = [strip("old", day(3), 70), strip("new", day(12), 70), strip("same", day(10, "06:00"), 70), strip("out", day(13), 70)];
    const e = exp({ cards: { "s:out": null } });
    const t = tableOf(e, cardsFor(e, [], strips));
    expect(t.fresh.map((c) => c.id)).toEqual(["same", "new"]);
    expect(t.older.map((c) => c.id)).toEqual(["old"]);
    expect(t.out.map((c) => c.id)).toEqual(["out"]);
  });
  it("is ready only when both sides are full, and then takes no more", () => {
    const four = laid([70, 71, 72, 73, 74], [80, 81, 82, 83]);
    expect([four.t.have, four.t.ready, answerOf(four.e, four.t)]).toEqual([[5, 4], false, null]);
    const more = { ref: "s:x", day: "2026-12-30" } as Card;
    expect(blocked(four.e, four.t, more, 0)).toBe("full");
    expect(blocked(four.e, four.t, more, 1)).toBeNull();
    const five = laid([70, 71, 72, 73, 74], [80, 81, 82, 83, 84]);
    expect(five.t.ready).toBe(true);
  });
  it("same-day: counts only days with both halves, one of each a day, and needs a date", () => {
    const at = (s: 0 | 1, i: number) => day(11 + i, s ? "08:00" : "09:30");
    const { e, t } = laid([70, 71, 72, 73, 74], [60, 61, 62, 63], { design: "pairs" }, at);
    expect([t.have, t.ready]).toEqual([[4, 4], false]);
    expect(blocked(e, t, { day: "2026-12-11" } as Card, 0)).toBe("taken");
    expect(blocked(e, t, { day: "2026-12-15" } as Card, 1)).toBeNull();
    expect(blocked(e, t, { day: null } as Card, 1)).toBe("undated");
    const all = laid([70, 71, 72, 73, 74, 90], [60, 61, 62, 63, 64], { design: "pairs" }, at);
    expect([all.t.have, all.t.ready]).toEqual([[5, 5], true]);
    expect(blocked(all.e, all.t, { day: "2026-12-30" } as Card, 0)).toBe("full");
    // the half day stays out of the answer
    expect(answerOf(all.e, all.t)!.values).toEqual([[70, 71, 72, 73, 74], [60, 61, 62, 63, 64]]);
  });
  it("a deleted reading leaves the table, and undoing that brings it back", () => {
    const { e, strips } = laid([70, 71, 72, 73, 74], [80, 81, 82, 83, 84]);
    const without = tableOf(e, cardsFor(e, [], strips.slice(1)));
    expect([without.gone, without.ready]).toEqual([["s:a0"], false]);
    expect(tableOf(e, cardsFor(e, [], strips)).ready).toBe(true);
  });
});

describe("the answer and its words", () => {
  it("says faster only when the interval leaves zero out", () => {
    const { e, t } = laid([82, 84, 85, 83, 86], [70, 72, 71, 73, 69]);
    const a = answerOf(e, t)!, w = wordsOf(e, a, "Your");
    expect(a.verdict).toBe("higher");
    expect(w.head).toBe("Your heart beats faster after coffee than without it.");
    expect(w.by).toBe("By 13 beats a minute, on average.");
    expect(w.range).toBe("With 95% confidence, the true difference is between 11 and 15.");
  });
  it("can't tell when it doesn't, and never calls that no difference", () => {
    const { e, t } = laid([82, 94, 92, 85, 106], [84, 96, 80, 75, 75]);
    const w = wordsOf(e, answerOf(e, t)!, "Your");
    expect(w.head).toBe("These readings can’t tell them apart.");
    expect(w.range).toBe("The true difference could be anything from 3 slower to 23 faster. That isn’t the same as no difference.");
  });
  it("slower reads the right way round, smallest first", () => {
    const { e, t } = laid([70, 72, 71, 73, 69], [82, 84, 85, 83, 86]);
    expect(wordsOf(e, answerOf(e, t)!, "Papa’s")).toMatchObject({ head: "Papa’s heart beats slower after coffee than without it.", range: "With 95% confidence, the true difference is between 11 and 15." });
  });
  it("doesn't round an edge of the interval onto zero", () => {
    const w = wordsOf(exp(), { gap: 4, lo: 0.4, hi: 7.6, verdict: "higher" } as never, "Your");
    expect(w.range).toContain("between 0.4 and 8");
  });
  it("plans enough readings for the size asked about", () => {
    expect(eachFor(10, 8, "groups")).toBeGreaterThan(eachFor(10, 8, "pairs")!);
    expect(eachFor(20, 8, "groups")).toBeLessThan(eachFor(10, 8, "groups")!);
    expect(eachFor(0.5, 20, "groups")).toBeNull();
  });
});

describe("what could have made it instead: only what is true of these readings", () => {
  const ids = (e: Experiment, t: ReturnType<typeof tableOf>) => doubts(e, answerOf(e, t)!).map((d) => d.id);
  const five = [70, 71, 72, 73, 74];
  it("nothing to say about a fair one", () => { const { e, t } = laid(five, five); expect(ids(e, t)).toEqual([]); });
  it("the hour of the day, round midnight too", () => {
    const { e, t } = laid(five, five, {}, (s, i) => day(11 + 2 * i + s, s ? "19:00" : "08:00"));
    expect(ids(e, t)).toEqual(["clock"]);
    // no difference was found, so there is none to explain away: the hour may be hiding one
    expect(doubts(e, answerOf(e, t)!)[0].text).toMatch(/made at 08:00 and the ones .* at 19:00\..*could be hiding a difference, or making one\.$/);
    const far = laid(five, five.map((v) => v + 30), {}, (s, i) => day(11 + 2 * i + s, s ? "19:00" : "08:00"));
    expect(doubts(far.e, answerOf(far.e, far.t)!)[0].text).toMatch(/could be the reason\.$/);
    const night = laid(five, five, {}, (s, i) => day(11 + 2 * i + s, i % 2 ? "23:30" : "00:30"));
    expect(ids(night.e, night.t)).toEqual([]);
  });
  it("says nothing about the hour when the hour is the question", () => {
    const { e, t } = laid(five, five, { design: "pairs", sides: ["in the evening", "in the morning"] }, (s, i) => day(11 + i, s ? "08:00" : "19:00"));
    expect(ids(e, t)).toEqual([]);
    const night = laid(five, five, { sides: ["after a bad night", "after a good one"] }, (s, i) => day(11 + 2 * i + s, s ? "19:00" : "08:00"));
    expect(ids(night.e, night.t)).toEqual(["clock"]);
  });
  it("one side all before the other", () => { const { e, t } = laid(five, five, {}, (s, i) => day(11 + 5 * s + i)); expect(ids(e, t)).toEqual(["order"]); });
  it("same-day readings always in the same order", () => {
    const { e, t } = laid(five, five, { design: "pairs" }, (s, i) => day(11 + i, s ? "08:00" : "09:00"));
    const d = doubts(e, answerOf(e, t)!);
    expect(d.map((x) => x.id)).toEqual(["second"]);
    expect(d[0].text).toContain("The reading after coffee always came second.");
  });
  it("older readings, a changed sorting, and a rhythm to look at first", () => {
    const { e, t } = laid(five, five, { createdAt: "2026-12-14T08:00:00Z", touched: true });
    expect(ids(e, t)).toEqual(["before", "touched"]);
    t.sides[0][0].look = true;
    expect(ids(e, t)[0]).toBe("look");
  });
});

describe("medicines are not for testing", () => {
  it.each(["after my metoprolol", "without the tablet", "On Amlodipine", "skipping a dose", "beta blocker day", "bina dawai"])("%s", (s) => expect(aboutMedicine(s)).toBe(true));
  it.each(["after coffee", "at rest", "on a work day", "after a bad night", "April mornings", "after school", "by the pool", "after gossip"])("%s is fine", (s) => expect(aboutMedicine(s)).toBe(false));
});

describe("kept, exported and brought back", () => {
  const make = () => { let n = 0; return new KeepStore(memoryBackend(), () => new Date("2026-12-20T08:00:00Z"), () => `x${++n}`); };
  it("lays, leaves out and picks up; closes once the numbers are over; says so when changed after", async () => {
    const s = make(), [me] = await s.profiles();
    const e = await s.startExperiment({ profileId: me.id, measure: "hr", sides: ["  after   coffee ", "without it"], each: 5, design: "groups" });
    expect(e.sides[0]).toBe("after coffee");
    await s.layCard(e.id, "s:1", 0); await s.layCard(e.id, "s:2", null);
    expect((await s.layCard(e.id, "s:1", undefined)).cards).toEqual({ "s:2": null });
    await s.openExperiment(e.id);
    await expect(s.layCard(e.id, "s:1", 1)).rejects.toMatchObject({ code: "badExperiment" });
    expect(await s.reopenExperiment(e.id)).toMatchObject({ openedAt: null, touched: true });
    const gone = await s.deleteExperiment(e.id);
    expect(await s.experiments()).toEqual([]);
    await s.restoreExperiment(gone);
    expect(await s.experiments(me.id)).toHaveLength(1);
  });
  it("refuses two sides that are the same, and an empty one", async () => {
    const s = make(), [me] = await s.profiles(), base = { profileId: me.id, measure: "hr" as const, each: 5, design: "groups" as const };
    await expect(s.startExperiment({ ...base, sides: ["Coffee", "coffee "] })).rejects.toMatchObject({ code: "badExperiment" });
    await expect(s.startExperiment({ ...base, sides: ["Coffee", " "] })).rejects.toMatchObject({ code: "badExperiment" });
  });
  it("goes with its person, travels in the export and comes back once", async () => {
    const s = make(), papa = await s.addProfile("Papa");
    const e = await s.startExperiment({ profileId: papa.id, measure: "qtc", sides: ["at rest", "after a walk"], each: 8, design: "pairs" });
    await s.layCard(e.id, "r:1", 1);
    const file = JSON.parse(JSON.stringify(await s.exportAll()));
    expect(file.schema).toBe(3);
    const t = make();
    expect(await t.importAll(file)).toMatchObject({ experiments: 1, skipped: 0 });
    expect(await t.importAll(file)).toMatchObject({ experiments: 1, skipped: 0 });
    expect(await t.experiments()).toEqual(await s.experiments());
    file.experiments.push({ ...file.experiments[0], id: "bad", each: 400 }, { ...file.experiments[0], id: "lost", profileId: "nobody" });
    expect((await make().importAll(file)).skipped).toBe(2);
    await s.deleteProfile(papa.id);
    expect(await s.experiments()).toEqual([]);
  });
  it("drops anything in a file that isn't a side", () => {
    const e = readExperiment({ ...exp(), cards: { "s:1": 0, "s:2": null, "s:3": 7, nonsense: 1 } })!;
    expect(e.cards).toEqual({ "s:1": 0, "s:2": null });
    expect(readExperiment({ ...exp(), sides: ["one"] })).toBeNull();
  });
});

describe("the files made from real heartbeats", () => {
  it("the rule is wrong at most 1 time in 20 where nothing was different, and looking early is far worse", () => {
    for (const f of checkFile.falseCalls) { expect(f.groups).toBeLessThanOrEqual(5); expect(f.pairs).toBeLessThanOrEqual(5); }
    expect(checkFile.peeking.falseCalls).toBeGreaterThan(2 * Math.max(...checkFile.falseCalls.map((f) => f.groups)));
  });
  it("the two worked examples come out one each way", () => {
    const say = examples.list.map((x) => called(groups(x.cards[0].map((c) => c.value), x.cards[1].map((c) => c.value))!));
    expect(say).toEqual(["lower", null]);
  });
});
