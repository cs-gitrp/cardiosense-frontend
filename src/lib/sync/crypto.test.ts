import { describe, expect, it } from "vitest";
import norm from "@/lib/cardiosense/fixtures/norm.json";
import { EXPORT_KIND, type ExportFile } from "@/lib/keep/types";
import { WrongKey, formatKey, newRecoveryKey, openFile, parseKey, sealFile, syncKey } from "./crypto";

const file = { kind: EXPORT_KIND, schema: 2, exportedAt: "2026-12-24T10:00:00Z", profiles: [{ id: "self", name: "Me", self: true, createdAt: "2026-12-01T00:00:00Z" }],
  readings: [{ id: "abc12345", profileId: "self", title: "ECG", analysis: norm }], strips: [] } as unknown as ExportFile;

describe("the recovery key", () => {
  it("is 56 characters in groups of four, comes back exactly, and forgives case, dashes and look-alike letters", async () => {
    const k = newRecoveryKey();
    const shown = await formatKey(k);
    expect(shown).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){13}[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(await parseKey(shown)).toEqual(k);
    expect(await parseKey(shown.toLowerCase().replace(/-/g, " "))).toEqual(k);
    expect(await parseKey(shown.replace(/0/g, "O").replace(/1/g, "l"))).toEqual(k);
  });
  it("catches a mistyped character instead of opening nothing later", async () => {
    const shown = await formatKey(newRecoveryKey());
    const i = shown.search(/[0-9A-Z]/), c = shown[i] === "A" ? "B" : "A";
    expect(await parseKey(shown.slice(0, i) + c + shown.slice(i + 1))).toBeNull();
    expect(await parseKey(shown.slice(0, -1))).toBeNull();
  });
});

describe("sealing", () => {
  it("only the same key and account open a reading; the server sees base64url and nothing readable", async () => {
    const k = newRecoveryKey();
    const data = await sealFile(file, await syncKey(k, "user-1"));
    expect(data).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(data).not.toContain("analysis");
    expect(await openFile(data, await syncKey(k, "user-1"))).toEqual(JSON.parse(JSON.stringify(file)));
    await expect(openFile(data, await syncKey(k, "user-2"))).rejects.toBeInstanceOf(WrongKey);
    await expect(openFile(data, await syncKey(newRecoveryKey(), "user-1"))).rejects.toBeInstanceOf(WrongKey);
  });
});
