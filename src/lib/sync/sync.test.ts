import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import norm from "@/lib/cardiosense/fixtures/norm.json";
import type { Analysis } from "@/lib/cardiosense/types";
import { memoryBackend } from "@/lib/keep/backend";
import { KeepStore } from "@/lib/keep/store";
import { WrongKey, newRecoveryKey, syncKey } from "./crypto";
import { KEY_CHECK, SyncError, checkKey, hasKeyCheck, removeAll, removeHere, sendAgain, syncId, syncNow, writeKeyCheck } from "./sync";

/** The backend's /v1/readings in memory: one account per token, its limits and its error words. */
function fakeServer(max = 50) {
  const rows = new Map<string, Map<string, { data: string; updated_at: string }>>();
  let clock = 0, gone = false;
  const answer = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const token = String((init.headers as Record<string, string>)?.authorization ?? "").replace("Bearer ", "");
    if (!token) return answer(401, { error: "Sign in to keep readings across devices." });
    if (gone) return answer(401, { error: "That account no longer exists, so there is nothing to sync to." });
    const mine = rows.get(token) ?? new Map();
    rows.set(token, mine);
    const m = /\/v1\/readings(?:\/([^/?]+))?$/.exec(url);
    if (!m) return answer(404, { error: "Not found." });
    const id = m[1] && decodeURIComponent(m[1]);
    const method = init.method ?? "GET";
    if (!id) return answer(200, { readings: Array.from(mine, ([k, v]) => ({ id: k, bytes: v.data.length, created_at: "", updated_at: v.updated_at })), max_readings: max });
    if (method === "PUT") {
      const counted = Array.from(mine.keys()).filter((k) => k !== KEY_CHECK).length;   // the key's proof is not counted
      if (id !== KEY_CHECK && !mine.has(id) && counted >= max) return answer(409, { error: "That would be more than 50 kept readings." });
      mine.set(id, { data: JSON.parse(String(init.body)).data, updated_at: `t${++clock}` });
      return answer(204);
    }
    const row = mine.get(id);
    if (!row) return answer(404, { error: "No kept reading with that name." });
    if (method === "DELETE") { mine.delete(id); return answer(204); }
    return answer(200, { id, data: row.data });
  });
  return { fetch, rows, goGone: () => { gone = true; } };
}

const device = () => {
  let t = Date.parse("2026-12-24T09:00:00Z"), n = 0;
  return new KeepStore(memoryBackend(), () => new Date((t += 60_000)), () => `id${Math.random().toString(36).slice(2, 8)}${++n}`);
};
const analysis = norm as unknown as Analysis;
const put = async (s: KeepStore, title: string) => s.save({ analysis, title, source: { kind: "demo", name: "norm" }, profileId: (await s.profiles())[0].id });

let server: ReturnType<typeof fakeServer>;
beforeEach(() => { localStorage.clear(); server = fakeServer(); vi.stubGlobal("fetch", server.fetch); });
afterEach(() => vi.unstubAllGlobals());

/** Two devices are two browsers: each has its own localStorage. */
async function asDevice<T>(name: string, f: () => Promise<T>): Promise<T> {
  const mine = JSON.parse(sessionStorage.getItem(`ls:${name}`) ?? "{}") as Record<string, string>;
  localStorage.clear();
  for (const [k, v] of Object.entries(mine)) localStorage.setItem(k, v);
  try { return await f(); } finally {
    const out: Record<string, string> = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; out[k] = localStorage.getItem(k)!; }
    sessionStorage.setItem(`ls:${name}`, JSON.stringify(out));
  }
}

describe("sync", () => {
  it("names readings and strips apart, inside the server's id rules", () => {
    expect(syncId("reading", "a")).toBe("r-a_____");
    expect(syncId("reading", "x1")).not.toBe(syncId("strip", "x1"));
    expect(syncId("strip", "with spaces/and:colons")).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  });

  it("a key's proof opens with the same key only", async () => {
    const bytes = newRecoveryKey(), k = await syncKey(bytes, "alice");
    expect(await hasKeyCheck("alice")).toBe(false);
    await writeKeyCheck(k, "alice");
    expect(await hasKeyCheck("alice")).toBe(true);
    await expect(checkKey(k, "alice")).resolves.toBeUndefined();
    await expect(checkKey(await syncKey(newRecoveryKey(), "alice"), "alice")).rejects.toBeInstanceOf(WrongKey);
    // the same recovery key under another account is another key
    await writeKeyCheck(await syncKey(bytes, "bob"), "bob");
    await expect(checkKey(k, "bob")).rejects.toBeInstanceOf(WrongKey);
  });

  it("moves a reading from one device to another, sealed, and only once", async () => {
    const a = device(), b = device(), key = await syncKey(newRecoveryKey(), "alice");
    await writeKeyCheck(key, "alice");
    const saved = await put(a, "Tuesday");
    const first = await asDevice("a", () => syncNow(a, key, "alice", "alice"));
    expect(first).toMatchObject({ sent: 1, added: 0, onServer: 1 });
    // the server holds ciphertext: nothing of the reading in the clear
    const stored = server.rows.get("alice")!.get(syncId("reading", saved.id))!.data;
    expect(stored).not.toMatch(/Tuesday|norm|heart_rate/i);

    const got = await asDevice("b", () => syncNow(b, key, "alice", "alice"));
    expect(got).toMatchObject({ added: 1, sent: 0 });
    const there = await b.readings();
    expect(there.map((r) => r.title)).toEqual(["Tuesday"]);
    expect(there[0].id).toBe(saved.id);

    // nothing changed: nothing moves
    expect(await asDevice("a", () => syncNow(a, key, "alice", "alice"))).toMatchObject({ sent: 0, added: 0, updated: 0 });
    expect(await asDevice("b", () => syncNow(b, key, "alice", "alice"))).toMatchObject({ sent: 0, added: 0, updated: 0 });
  });

  it("carries an edit across, and a removal, without bringing a removed reading back", async () => {
    const a = device(), b = device(), key = await syncKey(newRecoveryKey(), "alice");
    const saved = await put(a, "Walk");
    await asDevice("a", () => syncNow(a, key, "alice", "alice"));
    await asDevice("b", () => syncNow(b, key, "alice", "alice"));

    await b.setRecordedAt(saved.id, "2026-12-01");
    expect(await asDevice("b", () => syncNow(b, key, "alice", "alice"))).toMatchObject({ sent: 1 });
    expect(await asDevice("a", () => syncNow(a, key, "alice", "alice"))).toMatchObject({ updated: 1, sent: 0 });
    expect((await a.reading(saved.id))!.meta.recordedAt).toBe("2026-12-01");

    // removed on A: gone from the server, not pulled back to A
    await a.deleteReading(saved.id);
    expect(await asDevice("a", () => syncNow(a, key, "alice", "alice"))).toMatchObject({ removed: 1, added: 0, onServer: 0 });
    expect(await a.readings()).toHaveLength(0);
    // B still has it; it is never re-sent on its own, and B is asked
    const onB = await asDevice("b", () => syncNow(b, key, "alice", "alice"));
    expect(onB.sent).toBe(0);
    expect(onB.elsewhere.map((i) => i.localId)).toEqual([saved.id]);
    expect(await b.readings()).toHaveLength(1);
    expect((await asDevice("b", () => syncNow(b, key, "alice", "alice"))).elsewhere).toHaveLength(1);
    await asDevice("b", () => removeHere(b, "alice", onB.elsewhere));
    expect(await b.readings()).toHaveLength(0);
  });

  it("carries an experiment with its sorting, and its changes, to the other device", async () => {
    const a = device(), b = device(), key = (await syncKey(newRecoveryKey(), "alice"));
    const e = await a.startExperiment({ profileId: (await a.profiles())[0].id, measure: "hr", sides: ["after coffee", "without it"], each: 5, design: "groups" });
    await asDevice("a", () => syncNow(a, key, "alice", "alice"));
    expect(await asDevice("b", () => syncNow(b, key, "alice", "alice"))).toMatchObject({ added: 1, unreadable: 0 });
    await b.layCard(e.id, "s:one", 1);
    await asDevice("b", () => syncNow(b, key, "alice", "alice"));
    expect(await asDevice("a", () => syncNow(a, key, "alice", "alice"))).toMatchObject({ updated: 1 });
    expect((await a.experiments())[0].cards).toEqual({ "s:one": 1 });
  });

  it("sends a reading removed elsewhere again only when asked", async () => {
    const a = device(), b = device(), key = await syncKey(newRecoveryKey(), "alice");
    const saved = await put(a, "Keep");
    await asDevice("a", () => syncNow(a, key, "alice", "alice"));
    await asDevice("b", () => syncNow(b, key, "alice", "alice"));
    await a.deleteReading(saved.id);
    await asDevice("a", () => syncNow(a, key, "alice", "alice"));
    const onB = await asDevice("b", () => syncNow(b, key, "alice", "alice"));
    await asDevice("b", async () => sendAgain("alice", onB.elsewhere.map((i) => i.id)));
    expect(await asDevice("b", () => syncNow(b, key, "alice", "alice"))).toMatchObject({ sent: 1, elsewhere: [] });
  });

  it("keeps this device's copy when both changed, and says so", async () => {
    const a = device(), b = device(), key = await syncKey(newRecoveryKey(), "alice");
    const saved = await put(a, "Both");
    await asDevice("a", () => syncNow(a, key, "alice", "alice"));
    await asDevice("b", () => syncNow(b, key, "alice", "alice"));
    await a.setRecordedAt(saved.id, "2026-11-01");
    await b.setRecordedAt(saved.id, "2026-10-01");
    await asDevice("a", () => syncNow(a, key, "alice", "alice"));
    const onB = await asDevice("b", () => syncNow(b, key, "alice", "alice"));
    expect(onB).toMatchObject({ kept: 1, sent: 1 });
    expect((await b.reading(saved.id))!.meta.recordedAt).toBe("2026-10-01");
  });

  it("stops at a key that is not this account's, before touching anything", async () => {
    const a = device(), b = device();
    await put(a, "Mine");
    await asDevice("a", async () => syncNow(a, await syncKey(newRecoveryKey(), "alice"), "alice", "alice"));
    await expect(asDevice("b", async () => syncNow(b, await syncKey(newRecoveryKey(), "alice"), "alice", "alice"))).rejects.toBeInstanceOf(WrongKey);
    expect(await b.readings()).toHaveLength(0);
  });

  it("stops sending at the account's limit and keeps the rest here", async () => {
    server = fakeServer(3);
    vi.stubGlobal("fetch", server.fetch);
    const a = device(), key = await syncKey(newRecoveryKey(), "alice");
    await writeKeyCheck(key, "alice");
    for (const title of ["1", "2", "3", "4"]) await put(a, title);
    const r = await asDevice("a", () => syncNow(a, key, "alice", "alice"));
    expect(r).toMatchObject({ sent: 3, notSent: 1, onServer: 3 });
    expect(await a.readings()).toHaveLength(4);
  });

  it("says plainly when the account is gone or the sign-in ran out", async () => {
    const a = device(), key = await syncKey(newRecoveryKey(), "alice");
    await expect(syncNow(a, key, "", "alice")).rejects.toMatchObject({ problem: { k: "signedOut" } });
    server.goGone();
    const e = await syncNow(a, key, "alice", "alice").catch((x) => x);
    expect(e).toBeInstanceOf(SyncError);
    expect(e.problem.k).toBe("gone");
  });

  it("removing every synced copy leaves each device's readings", async () => {
    const a = device(), key = await syncKey(newRecoveryKey(), "alice");
    await writeKeyCheck(key, "alice");
    await put(a, "Stay");
    await asDevice("a", () => syncNow(a, key, "alice", "alice"));
    expect(await removeAll("alice", "alice")).toBe(1);
    expect(server.rows.get("alice")!.size).toBe(0);
    expect(server.rows.get("alice")!.has(KEY_CHECK)).toBe(false);
    expect(await a.readings()).toHaveLength(1);
  });
});
