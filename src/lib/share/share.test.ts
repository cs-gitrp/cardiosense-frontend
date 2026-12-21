// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import norm from "@/lib/cardiosense/fixtures/norm.json";
import type { Analysis } from "@/lib/cardiosense/types";
import { fromBase64Url, makeShare, myShares, openShare, seal, shareUrl, stopShare, toBase64Url, unseal } from "./share";

if (!globalThis.crypto) vi.stubGlobal("crypto", webcrypto);
const mem = new Map<string, string>();
let full = false;
vi.stubGlobal("localStorage", { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error("full"); mem.set(k, v); } });

const analysis = norm as unknown as Analysis;
const reading = { analysis, recordedAt: "2026-12-12", note: { tags: ["palpitations" as const], text: "after coffee", updatedAt: "2026-12-12T00:00:00Z" } };

/** The API, as api/shares.py answers. */
function server() {
  const rows = new Map<string, { data: string; revoke_hash: string; expires_at: string }>();
  const seen: string[] = [];
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const fetchImpl = (async (url: string, init: RequestInit = {}) => {
    seen.push(`${init.method ?? "GET"} ${url} ${init.body ?? ""}`);
    const id = url.match(/shares\/([\w-]{22})/)?.[1];
    if (!id) {
      const b = JSON.parse(String(init.body)), nid = toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
      rows.set(nid, { ...b, expires_at: new Date(Date.now() + b.days * 86400e3).toISOString() });
      return reply(201, { id: nid, expires_at: rows.get(nid)!.expires_at });
    }
    if (url.endsWith("/revoke")) {
      const h = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.parse(String(init.body)).token))).toString("hex");
      if (rows.has(id) && rows.get(id)!.revoke_hash !== h) return reply(403, { error: "no" });
      rows.delete(id);
      return reply(200, { stopped: true });
    }
    const r = rows.get(id);
    return r ? reply(200, { data: r.data, expires_at: r.expires_at }) : reply(410, { error: "gone" });
  }) as unknown as typeof fetch;
  return { rows, seen, o: { fetchImpl } };
}

beforeEach(() => { mem.clear(); full = false; });

describe("share links", () => {
  it("opens for whoever has the link, and stops the moment it is stopped", async () => {
    const s = server();
    const mine = await makeShare(reading, { days: 7, for: "doctor", readingId: "r1" }, s.o);
    const url = new URL(shareUrl(mine, "https://cs.example"));
    expect(url.pathname).toBe(`/r/${mine.id}`);
    expect(url.searchParams.get("lens")).toBe("clinician");
    const got = await openShare(mine.id, url.hash.slice(1), s.o);
    expect(got.analysis).toEqual(analysis);
    expect(got.note).toMatchObject({ tags: ["palpitations"], text: "after coffee" });
    expect(myShares("r1")).toHaveLength(1);
    await stopShare(mine, s.o);
    await expect(openShare(mine.id, mine.key, s.o)).rejects.toMatchObject({ problem: "gone" });
    expect(myShares()).toEqual([]);
  });

  it("never sends the key, the token or anything readable before it is stopped", async () => {
    const s = server();
    const mine = await makeShare(reading, { days: 1, for: "family", readingId: null }, s.o);
    await openShare(mine.id, mine.key, s.o);
    const sent = s.seen.join("\n");
    for (const secret of [mine.key, mine.token, "palpitations", "coffee", "2026-12-12", "diagnosis"]) expect(sent).not.toContain(secret);
    const stored = Buffer.from(fromBase64Url(Array.from(s.rows.values())[0].data)).toString("latin1");
    for (const word of ["diagnosis", "coffee", "cardiosense"]) expect(stored).not.toContain(word);
  });

  it("does not open with another key, a changed byte or a cut link", async () => {
    const s = server();
    const a = await makeShare(reading, { days: 7, for: "doctor", readingId: null }, s.o), b = await makeShare(reading, { days: 7, for: "doctor", readingId: null }, s.o);
    expect(Array.from(s.rows.values())[0].data).not.toBe(Array.from(s.rows.values())[1].data);
    await expect(openShare(a.id, b.key, s.o)).rejects.toMatchObject({ problem: "unreadable" });
    const row = s.rows.get(a.id)!, bytes = fromBase64Url(row.data);
    bytes[40] ^= 1;
    row.data = toBase64Url(bytes);
    await expect(openShare(a.id, a.key, s.o)).rejects.toMatchObject({ problem: "unreadable" });
    const n = s.seen.length;
    for (const k of ["", a.key.slice(0, 40)]) await expect(openShare(b.id, k, s.o)).rejects.toMatchObject({ problem: "incomplete" });
    expect(s.seen).toHaveLength(n); // a cut link is not even asked for
  });

  it("makes no link it could not stop later", async () => {
    const s = server();
    full = true;
    await expect(makeShare(reading, { days: 7, for: "doctor", readingId: null }, s.o)).rejects.toThrow(/could not have stopped it/);
    expect(s.rows.size).toBe(0);
  });

  it("drops anything unsafe from a reading somebody else made", async () => {
    const key = crypto.getRandomValues(new Uint8Array(32));
    const evil = { ...analysis, criteria: { rules: [{ name: "x", url: "javascript:alert(1)" }, { name: "y", url: "https://ok.example/a" }] } } as unknown as Analysis;
    const got = await unseal(await seal({ analysis: evil, recordedAt: "<b>", note: { tags: ["nonsense"] as never, text: "x".repeat(5000), updatedAt: "" } }, key), key);
    expect(JSON.stringify(got.analysis)).not.toContain("javascript:");
    expect(JSON.stringify(got.analysis)).toContain("https://ok.example/a");
    expect(got.recordedAt).toBeNull();
    expect(got.note!.tags).toEqual([]);
    expect(got.note!.text.length).toBeLessThanOrEqual(1000);
    await expect(unseal(await seal({ analysis: { hello: 1 } as never, recordedAt: null, note: null }, key), key)).rejects.toMatchObject({ problem: "unreadable" });
  });

  it("forgets links that have expired", async () => {
    const s = server();
    await makeShare(reading, { days: 1, for: "doctor", readingId: "a" }, s.o);
    expect(myShares("a", Date.now() + 23 * 3600e3)).toHaveLength(1);
    expect(myShares("a", Date.now() + 25 * 3600e3)).toHaveLength(0);
  });
});
