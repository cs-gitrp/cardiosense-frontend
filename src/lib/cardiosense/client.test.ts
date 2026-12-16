import { afterEach, describe, expect, it, vi } from "vitest";
import invalid from "./fixtures/error_invalid.json";
import predictionInvalid from "./fixtures/prediction_invalid.json";
import samples from "./fixtures/samples.json";
import { API_URL, ApiError, analyzeFiles, errorCopy, getSamples, predictClinical } from "./client";

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

afterEach(() => vi.useRealTimers());

async function caught(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    return e as ApiError;
  }
  throw new Error("expected a rejection");
}

describe("client", () => {
  it("returns the answer and calls the right address", async () => {
    const f = vi.fn(async () => json(samples));
    expect(await getSamples({ fetchImpl: f as unknown as typeof fetch })).toHaveLength(11);
    expect(f).toHaveBeenCalledWith(`${API_URL}/v1/samples`, expect.any(Object));
  });

  it("uploads files with the optional rate and units", async () => {
    const f = vi.fn(async (_: string, init?: RequestInit) => {
      const body = init!.body as FormData;
      expect(body.getAll("files")).toHaveLength(2);
      expect(body.get("fs")).toBe("250");
      expect(body.get("units")).toBe("uV");
      return json({ ok: true });
    });
    const files = [new File(["x"], "a.hea"), new File(["y"], "a.dat")];
    await analyzeFiles(files, { fs: 250, units: "uV", fetchImpl: f as unknown as typeof fetch });
    expect(f.mock.calls[0][0]).toBe(`${API_URL}/v1/ecg/analyze`);
  });

  it("turns the API's 422 into an invalid error with its own words", async () => {
    const e = await caught(analyzeFiles([new File(["x"], "a.csv")], { fetchImpl: (async () => json(invalid, 422)) as unknown as typeof fetch }));
    expect(e.kind).toBe("invalid");
    expect(e.message).toMatch(/sampling rate/);
    const p = await caught(predictClinical({ age: 58 }, { fetchImpl: (async () => json(predictionInvalid, 422)) as unknown as typeof fetch }));
    expect(p.problems).toEqual(["sex: required", "chest_pain: required"]);
  });

  it("maps statuses to kinds, with Retry-After", async () => {
    const at = async (status: number, headers = {}) =>
      caught(getSamples({ fetchImpl: (async () => json({ error: "x" }, status, headers)) as unknown as typeof fetch }));
    expect((await at(413)).kind).toBe("too_large");
    expect((await at(404)).kind).toBe("not_found");
    expect((await at(503)).kind).toBe("unavailable");
    expect((await at(500)).kind).toBe("server");
    const r = await at(429, { "Retry-After": "42" });
    expect(r.kind).toBe("rate_limited");
    expect(r.retryAfterSeconds).toBe(42);
    expect(errorCopy(r).detail).toMatch(/42 seconds/);
  });

  it("tells unreachable, offline and timeout apart", async () => {
    const down = (async () => { throw new TypeError("Failed to fetch"); }) as unknown as typeof fetch;
    expect((await caught(getSamples({ fetchImpl: down }))).kind).toBe("unreachable");
    const spy = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect((await caught(getSamples({ fetchImpl: down }))).kind).toBe("offline");
    spy.mockRestore();
    const hang = ((_: string, init?: RequestInit) => new Promise((_r, reject) => {
      init!.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    })) as unknown as typeof fetch;
    expect((await caught(getSamples({ fetchImpl: hang, timeoutMs: 10 }))).kind).toBe("timeout");
  });

  it("lets a cancelled request go quietly, not as an error to show", async () => {
    const ctrl = new AbortController();
    const hang = ((_: string, init?: RequestInit) => new Promise((_r, reject) => {
      init!.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    })) as unknown as typeof fetch;
    const p = getSamples({ fetchImpl: hang, signal: ctrl.signal });
    ctrl.abort();
    const e = await caught(p);
    expect(e).not.toBeInstanceOf(ApiError);
  });

  it("has words for every kind", () => {
    for (const k of ["offline", "unreachable", "timeout", "too_large", "invalid", "rate_limited", "not_found", "unavailable", "server"] as const) {
      const c = errorCopy(new ApiError(k, "m"));
      expect(c.title.length).toBeGreaterThan(3);
      expect(c.detail.length).toBeGreaterThan(0);
    }
    expect(errorCopy(new Error("x")).retry).toBe(true);
  });
});
