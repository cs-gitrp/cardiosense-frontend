import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import answer from "@/lib/cardiosense/fixtures/photo_1avb.json";
import { ApiError } from "@/lib/cardiosense/client";
import type { PhotoAnalysis } from "@/lib/cardiosense/photo";
import { memoryBackend } from "@/lib/keep/backend";
import { setKeepStore } from "@/lib/keep/client";
import { KeepStore } from "@/lib/keep/store";
import { MAX_BATCH, minutesLeft, nextUp, reducer, sortFiles, type Batch } from "@/lib/keep/photoBatch";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import { PhotoBatch } from "./PhotoBatch";

const ambiguous = answer as unknown as PhotoAnalysis;
const clear = { ...ambiguous, printout: { ...ambiguous.printout, header: { ...ambiguous.printout.header, date: { ...ambiguous.printout.header!.date!, ambiguous: false } } } } as PhotoAnalysis;
const pic = (name: string, size = 1000) => new File([new Uint8Array(size)], name, { type: name.endsWith(".pdf") ? "application/pdf" : "image/jpeg" });
const empty: Batch = { items: [], skipped: [], paused: false };
const TODAY = "2026-12-23";

describe("the queue", () => {
  it("takes photos and PDFs up to the limit, and says why it left the rest out", () => {
    const { take, skipped } = sortFiles([pic("a.jpg"), pic("b.pdf"), pic("c.txt"), pic("d.jpg", 21 * 1024 * 1024)], MAX_BATCH);
    expect(take.map((f) => f.name)).toEqual(["a.jpg", "b.pdf"]);
    expect(skipped).toEqual([{ name: "c.txt", why: "format" }, { name: "d.jpg", why: "too_large" }]);
    expect(sortFiles([pic("x.jpg"), pic("y.jpg")], 1).skipped).toEqual([{ name: "y.jpg", why: "many" }]);
  });
  it("reads one at a time, fills a printed date only when it is not ambiguous, and keeps refusals out", () => {
    let s = reducer(empty, { t: "add", files: [pic("a.jpg"), pic("b.jpg"), pic("c.jpg")] });
    const [a, b, c] = s.items;
    expect(nextUp(s, 0)?.id).toBe(a.id);
    s = reducer(s, { t: "start", id: a.id, at: 0 });
    expect(nextUp(s, 0)).toBeUndefined();                                    // never two at once
    s = reducer(s, { t: "read", id: a.id, analysis: clear, at: 61_000, today: TODAY });
    expect(s.items[0]).toMatchObject({ status: "read", date: "2024-03-05", keep: true, seconds: 61 });
    s = reducer(s, { t: "start", id: b.id, at: 61_000 });
    s = reducer(s, { t: "read", id: b.id, analysis: ambiguous, at: 150_000, today: TODAY });
    expect(s.items[1]).toMatchObject({ date: "", dateFirst: "2024-03-05", dateOther: "2024-05-03", dateText: "05-03-24" });
    s = reducer(s, { t: "start", id: c.id, at: 150_000 });
    s = reducer(s, { t: "refused", id: c.id, refusal: { code: "not_ecg", said: "", layouts: [], leads: null, ecgFound: false, reason: null, status: 422 }, at: 160_000 });
    expect(s.items[2]).toMatchObject({ status: "refused", keep: false });
    expect(reducer(s, { t: "set", id: c.id, keep: true }).items[2].keep).toBe(false);   // a refused picture can't be kept
  });
  it("pauses after the current one, waits when the service asks, and estimates the time left", () => {
    let s = reducer(empty, { t: "add", files: [pic("a.jpg"), pic("b.jpg"), pic("c.jpg")] });
    s = reducer(s, { t: "pause", paused: true });
    expect(nextUp(s, 0)).toBeUndefined();
    s = reducer(s, { t: "pause", paused: false });
    s = reducer(s, { t: "later", id: s.items[0].id, until: 30_000 });
    expect(nextUp(s, 1_000)?.id).toBe(s.items[1].id);                        // the held one waits, the next goes
    expect(nextUp(s, 31_000)?.id).toBe(s.items[0].id);
    s = reducer(s, { t: "start", id: s.items[1].id, at: 0 });
    s = reducer(s, { t: "read", id: s.items[1].id, analysis: clear, at: 90_000, today: TODAY });
    expect(minutesLeft(s)).toBe(3);                                          // two left at 90 s each
  });
});

describe("the page", () => {
  let store: KeepStore;
  beforeEach(() => { store = new KeepStore(memoryBackend()); setKeepStore(store); });
  afterEach(cleanup);

  it("reads each printout in turn, explains a refusal, asks about an ambiguous date, then saves the kept ones by date", async () => {
    const profiles = await store.profiles();
    const calls: string[] = [];
    let active = 0, most = 0;
    const read = async (f: File) => {
      calls.push(f.name); active++; most = Math.max(most, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      if (f.name === "receipt.jpg") throw new ApiError("invalid", "not an ECG", [], 422, null, { code: "not_ecg" });
      return f.name === "2019.jpg" ? clear : ambiguous;
    };
    render(<PrefsProvider initial={{ theme: "light", lens: "me", lang: "en" }}>
      <PhotoBatch profiles={profiles} profileId={profiles[0].id} onProfile={() => {}} read={read} initialFiles={[pic("2019.jpg"), pic("receipt.jpg"), pic("2021.jpg")]} />
    </PrefsProvider>);
    await waitFor(() => expect(screen.getByText(/3 of 3 read/)).toBeTruthy());
    expect(calls).toEqual(["2019.jpg", "receipt.jpg", "2021.jpg"]);
    expect(most).toBe(1);                                                    // never two at once
    expect(screen.getByText(/Not read: This doesn't look like an ECG printout/)).toBeTruthy();
    expect(screen.getByText(/One still needs you to say which date the printout means/)).toBeTruthy();
    const ask = screen.getByRole("group", { name: /The printout says 05-03-24: which is it\?/ });
    fireEvent.click(within(ask).getByLabelText("3 May 2024"));
    const save = screen.getByRole("button", { name: "Save 2 to My heart" });
    await act(async () => { fireEvent.click(save); });
    await waitFor(() => expect(screen.getAllByText("saved")).toHaveLength(2));
    const kept = await store.readings(profiles[0].id);
    expect(kept.map((r) => r.recordedAt).sort()).toEqual(["2024-03-05", "2024-05-03"]);
    expect(kept.every((r) => r.source.kind === "photo")).toBe(true);
    expect(screen.getAllByRole("link", { name: "Open in My heart" })).toHaveLength(2);
  });
});
