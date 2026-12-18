import { describe, expect, it, vi } from "vitest";
import answer from "./fixtures/photo_1avb.json";
import { API_URL, ApiError, apiErrorFrom } from "./client";
import { photoLeadsRead } from "./explain";
import {
  KIND_SNR_FALLBACK, REFUSAL_CODES, REFUSAL_TIPS, accuracyTable, anyUrgent, checkPhoto, errorRatio, flaggedFields,
  isPhotoAnalysis, isPhotoFile, knownKind, labelAt, photoForm, photoRefusal, printedDate, readPhoto, snrBand,
  toDisplay, tracePath, translatorRows, turnPoint, turnTransform, turnedSize, uprightTurn,
  type PhotoAnalysis, type PhotoImage, type Printout, type Pt, type Turn,
} from "./photo";

const A = answer as unknown as PhotoAnalysis;

// ── a fake XMLHttpRequest: records the request, then answers as told ─────────────

class FakeXhr {
  static last: FakeXhr;
  method = ""; url = ""; body: FormData | null = null; status = 0; responseText = ""; responseType = "";
  headers: Record<string, string> = {};
  private on: Record<string, ((e?: unknown) => void)[]> = {};
  private upOn: Record<string, ((e?: unknown) => void)[]> = {};
  upload = { addEventListener: (k: string, f: (e?: unknown) => void) => { (this.upOn[k] ??= []).push(f); } };
  aborted = false;
  constructor() { FakeXhr.last = this; }
  open(m: string, u: string) { this.method = m; this.url = u; }
  send(b: FormData) { this.body = b; }
  addEventListener(k: string, f: (e?: unknown) => void) { (this.on[k] ??= []).push(f); }
  getResponseHeader(k: string) { return this.headers[k.toLowerCase()] ?? null; }
  getAllResponseHeaders() { return Object.entries(this.headers).map(([k, v]) => `${k}: ${v}`).join("\r\n"); }
  abort() { this.aborted = true; this.fire("abort"); }
  fire(k: string, e?: unknown) { (this.on[k] ?? []).forEach((f) => f(e)); }
  fireUp(k: string, e?: unknown) { (this.upOn[k] ?? []).forEach((f) => f(e)); }
  answer(status: number, body: unknown, headers: Record<string, string> = {}) {
    this.status = status; this.responseText = JSON.stringify(body); this.headers = headers; this.fire("load");
  }
}
const xhr = () => new FakeXhr() as unknown as XMLHttpRequest;
const png = () => new File([new Uint8Array([137, 80, 78, 71])], "ecg.png", { type: "image/png" });

describe("which files are photos", () => {
  it("knows photo and PDF names, case-insensitively", () => {
    expect(isPhotoFile({ name: "A.JPG" })).toBe(true);
    expect(isPhotoFile({ name: "scan.pdf" })).toBe(true);
    expect(isPhotoFile({ name: "x.heic" })).toBe(true);
    expect(isPhotoFile({ name: "x.csv" })).toBe(false);
    expect(isPhotoFile({ name: "x.gif" })).toBe(false);
  });
  it("takes one picture at a time, at most 20 MB, never mixed with recording files", () => {
    expect(checkPhoto([{ name: "a.png", size: 10 }])).toEqual({ ok: true });
    expect(checkPhoto([{ name: "a.png", size: 10 }, { name: "b.jpg", size: 10 }])).toEqual({ ok: false, kind: "many" });
    expect(checkPhoto([{ name: "a.png", size: 10 }, { name: "a.csv", size: 10 }])).toEqual({ ok: false, kind: "mixed" });
    expect(checkPhoto([{ name: "a.png", size: 21 * 1024 * 1024 }])).toEqual({ ok: false, kind: "too_large" });
  });
});

describe("the request", () => {
  it("sends the file as `file`, and the layout only when picked", () => {
    const f = png();
    const plain = photoForm(f);
    expect(plain.get("file")).toBeInstanceOf(File);
    expect((plain.get("file") as File).name).toBe("ecg.png");
    expect(plain.get("layout")).toBeNull();
    expect(photoForm(f, "6x2").get("layout")).toBe("6x2");
  });

  it("posts to /v1/ecg/image, reports upload progress, then resolves with the answer", async () => {
    const seen: (number | null)[] = [];
    const p = readPhoto(png(), { xhr, layout: "3x4", onUpload: (x) => seen.push(x) });
    const x = FakeXhr.last;
    expect(x.method).toBe("POST");
    expect(x.url).toBe(`${API_URL}/v1/ecg/image`);
    expect(x.body!.get("layout")).toBe("3x4");
    x.fireUp("progress", { lengthComputable: true, loaded: 50, total: 200 });
    x.fireUp("load");
    x.answer(200, answer);
    const a = await p;
    expect(isPhotoAnalysis(a)).toBe(true);
    expect(seen).toEqual([0.25, null]);
  });

  it("turns a refusal into an ApiError that keeps its code and details", async () => {
    const p = readPhoto(png(), { xhr });
    FakeXhr.last.answer(422, { error: "We found ECG traces but could not tell how the leads are arranged.", code: "layout_unknown", layouts: ["3x4", "6x2", "12x1"] });
    const e = await p.catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.kind).toBe("invalid");
    expect(e.body.code).toBe("layout_unknown");
    expect(photoRefusal(e)).toMatchObject({ code: "layout_unknown", layouts: ["3x4", "6x2", "12x1"] });
  });

  it("cancels without an error to show, and times out with one", async () => {
    const ctrl = new AbortController();
    const p = readPhoto(png(), { xhr, signal: ctrl.signal });
    ctrl.abort();
    const e = await p.catch((x) => x);
    expect(FakeXhr.last.aborted).toBe(true);
    expect(e.name).toBe("AbortError");

    vi.useFakeTimers();
    const q = readPhoto(png(), { xhr, timeoutMs: 1000 });
    vi.advanceTimersByTime(1001);
    const te = await q.catch((x) => x);
    vi.useRealTimers();
    expect(te).toBeInstanceOf(ApiError);
    expect(te.kind).toBe("timeout");
  });

  it("reads Retry-After only when the server exposed it", async () => {
    const p = readPhoto(png(), { xhr });
    FakeXhr.last.answer(429, { error: "slow down" }, { "retry-after": "12" });
    expect((await p.catch((x) => x)).retryAfterSeconds).toBe(12);
    const q = readPhoto(png(), { xhr });
    FakeXhr.last.answer(429, { error: "slow down" });
    expect((await q.catch((x) => x)).retryAfterSeconds).toBeNull();
  });

  it("says unreachable when the request never gets an answer", async () => {
    const p = readPhoto(png(), { xhr });
    FakeXhr.last.fire("error");
    expect((await p.catch((x) => x)).kind).toBe("unreachable");
  });
});

describe("refusals", () => {
  const err = (status: number, body: Record<string, unknown>) => apiErrorFrom(status, body);
  it("knows every code the endpoint sends, with tips for each", () => {
    for (const code of REFUSAL_CODES) {
      const status = code === "too_large" ? 413 : code === "unsupported" ? 415 : code === "digitiser_unavailable" ? 503 : 422;
      const r = photoRefusal(err(status, { error: `said ${code}`, code }));
      expect(r, code).toMatchObject({ code, said: `said ${code}`, status });
      expect(REFUSAL_TIPS[code], code).toBeGreaterThanOrEqual(2);
    }
  });
  it("treats a 413 from the size check (no code) as too_large; other errors are not photo refusals", () => {
    expect(photoRefusal(err(413, { error: "The image is larger than 20 MB." }))?.code).toBe("too_large");
    expect(photoRefusal(err(429, { error: "slow down" }))).toBeNull();
    expect(photoRefusal(err(422, { error: "x", code: "made_up" }))).toBeNull();
    expect(photoRefusal(new Error("x"))).toBeNull();
  });
  it("offers the three layouts even when the server didn't list them", () => {
    expect(photoRefusal(err(422, { error: "x", code: "layout_unknown" }))?.layouts).toEqual(["3x4", "6x2", "12x1"]);
  });
  it("unreadable: names the leads still traced along at least half, lead II first", () => {
    const r = photoRefusal(err(422, { error: "x", code: "unreadable", leads: {
      I: { recovered: 0.2, confidence: 0.3, level: "little" }, II: { recovered: 0.6, confidence: 0.4, level: "partial" },
      V1: { recovered: 1, confidence: 0.5, level: "full" }, V2: { recovered: 0, confidence: null, level: "not_found" },
    } }))!;
    expect(photoLeadsRead(r)).toEqual(["II", "V1"]);
  });
});

describe("overlay geometry", () => {
  const v = (turn: Turn) => ({ w: 400, h: 200, turn });
  it("turns a point clockwise, staying inside the turned picture", () => {
    expect(turnPoint([0, 0], v(90))).toEqual([200, 0]);
    expect(turnPoint([400, 0], v(90))).toEqual([200, 400]);
    expect(turnPoint([0, 0], v(180))).toEqual([400, 200]);
    expect(turnPoint([0, 0], v(270))).toEqual([0, 400]);
    expect(turnPoint([10, 20], v(0))).toEqual([10, 20]);
    expect(turnedSize(400, 200, 90)).toEqual({ w: 200, h: 400 });
    expect(turnedSize(400, 200, 180)).toEqual({ w: 400, h: 200 });
  });

  it("maps image pixels to displayed pixels at any width", () => {
    expect(toDisplay([200, 100], v(0), 800)).toEqual([400, 200]);
    expect(toDisplay([200, 100], v(0), 100)).toEqual([50, 25]);
    // turned a quarter: 200 px wide picture shown 100 px wide
    expect(toDisplay([400, 0], v(90), 100)).toEqual([100, 200]);
    // the fixture's own page: its V1 box corner at a phone width and a wide screen
    const im = A.image;
    const corner = im.leads.V1.boxes[0][0];
    const [x1, y1] = toDisplay(corner, { w: im.width, h: im.height, turn: 0 }, 358);
    const [x2, y2] = toDisplay(corner, { w: im.width, h: im.height, turn: 0 }, 1200);
    expect(x2 / x1).toBeCloseTo(1200 / 358, 6);
    expect(y2 / y1).toBeCloseTo(1200 / 358, 6);
    expect(x1).toBeCloseTo((corner[0] * 358) / im.width, 6);
  });

  it("the SVG transform puts every point exactly where turnPoint says", () => {
    // apply "translate(a b) rotate(r)" to a point the way SVG does: rotate first, then translate
    const apply = (s: string, [x, y]: Pt): Pt => {
      if (!s) return [x, y];
      const [, tx, ty, r] = s.match(/translate\(([-\d.]+) ([-\d.]+)\) rotate\((\d+)\)/)!.map(Number);
      const rad = (r * Math.PI) / 180;
      const rx = x * Math.cos(rad) - y * Math.sin(rad), ry = x * Math.sin(rad) + y * Math.cos(rad);
      return [rx + tx, ry + ty];
    };
    for (const turn of [0, 90, 180, 270] as Turn[]) {
      for (const p of [[0, 0], [400, 0], [123, 45], [400, 200]] as Pt[]) {
        const [ax, ay] = apply(turnTransform(v(turn)), p);
        const [bx, by] = turnPoint(p, v(turn));
        expect(ax, `${turn} ${p}`).toBeCloseTo(bx, 6);
        expect(ay, `${turn} ${p}`).toBeCloseTo(by, 6);
      }
    }
  });

  it("keeps gaps in a trace as gaps, and rounds to a tenth of a pixel", () => {
    expect(tracePath([[[0, 0], [1.234, 2.345]], [[5, 5]], [[10, 10], [11, 12]]])).toBe("M0 0L1.2 2.3M10 10L11 12");
    expect(tracePath([])).toBe("");
  });

  it("labels a box at its top-left corner after the turn", () => {
    const box: Pt[] = [[10, 20], [110, 20], [110, 70], [10, 70]];
    expect(labelAt(box, v(0))).toEqual([10, 20]);
    expect(labelAt(box, v(90))).toEqual([130, 10]);
    expect(labelAt([], v(0))).toBeNull();
  });

  it("finds the upright turn from the direction of time, on the real page and on it turned", () => {
    const im = A.image;
    expect(uprightTurn(im.leads)).toBe(0);
    // the same page photographed a quarter turn anticlockwise: needs a quarter turn clockwise to stand up
    const turned = (turn: Turn): PhotoImage["leads"] => {
      const back = ((360 - turn) % 360) as Turn; // rotate the picture the other way to simulate the photo
      return Object.fromEntries(Object.entries(im.leads).map(([k, l]) => [k, {
        boxes: l.boxes, traces: l.traces.map((t) => t.map((p) => turnPoint(p, { w: im.width, h: im.height, turn: back }))),
      }]));
    };
    expect(uprightTurn(turned(90))).toBe(90);
    expect(uprightTurn(turned(180))).toBe(180);
    expect(uprightTurn(turned(270))).toBe(270);
    expect(uprightTurn({})).toBeNull();
  });
});

describe("accuracy by kind of picture", () => {
  it("uses the answer's measured table, best first, and knows only a PDF for sure", () => {
    const t = accuracyTable(A.image);
    expect(t[0]).toEqual({ kind: "clean render", snr: 19.6 });
    expect(t.at(-1)).toEqual({ kind: "phone photo", snr: 0 });
    expect(knownKind(A.image)).toBeNull();
    expect(knownKind({ ...A.image, kind: "pdf" })).toBe("PDF");
  });
  it("falls back to the recorded results when an answer has no table", () => {
    const t = accuracyTable({ ...A.image, quality: {} });
    expect(Object.fromEntries(t.map((r) => [r.kind, r.snr]))).toEqual(KIND_SNR_FALLBACK);
  });
  it("puts SNR into words by the size of the error", () => {
    expect(errorRatio(20)).toBeCloseTo(0.1);
    expect(errorRatio(0)).toBe(1);
    expect(snrBand(19.6)).toBe("close");
    expect(snrBand(6.9)).toBe("rough");
    expect(snrBand(0)).toBe("poor");
  });
});

describe("paper translator", () => {
  const P = (statements: Printout["statements"], extra: Partial<Printout> = {}): Printout => ({ available: true, header: null, statements, ...extra });
  const st = (o: Partial<Printout["statements"][0]>) => ({
    text: "x", matched: null, ptbxl: null, plain: null, machine_unsure: null, overrule: null, urgent: false, ...o,
  });
  it("gives plain words in the reader's language, verbatim text for unknown lines, and the machine's doubt", () => {
    const rows = translatorRows(A.printout, "hinglish");
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({ matched: false, plain: null, text: "Sinusrhythmwith1stdegreeA-Vblock" });
    expect(rows[1]).toMatchObject({ matched: true, unsure: "possible" });
    expect(rows[1].plain).toMatch(/P wave ka shape/);
    expect(rows[1].ours).toMatchObject({ code: "LAO/LAE", call: null });
    expect(translatorRows(A.printout, "en")[1].plain).toMatch(/^The P wave/);
  });
  it("marks a statement urgent when it or any of its parts is", () => {
    const rows = translatorRows(P([st({ text: "Sinus rhythm with acute MI", parts: [st({ text: "Sinus rhythm" }), st({ text: "acute MI", urgent: true })] })]), "en");
    expect(rows[0].urgent).toBe(true);
    expect(anyUrgent(rows)).toBe(true);
    expect(anyUrgent(translatorRows(A.printout, "en"))).toBe(false);
  });
  it("shows nothing when the text could not be read", () => {
    expect(translatorRows({ available: false, header: null, statements: [] }, "en")).toEqual([]);
    expect(translatorRows(null, "en")).toEqual([]);
  });
  it("lists the printed measurements that differ from ours by more than the rule", () => {
    expect(flaggedFields(A.printout).map((r) => r.field)).toEqual(["heart_rate_bpm", "pr_ms", "qt_ms", "qrs_axis_deg"]);
  });
});

describe("the printed date", () => {
  it("offers both readings when day and month could swap", () => {
    expect(printedDate(A.printout, "2026-12-18")).toEqual({ text: "05-03-24", iso: "2024-03-05", other: "2024-05-03" });
  });
  it("takes an unambiguous date as printed, and ignores dates after today", () => {
    const p = (iso: string, ambiguous: boolean): Printout => ({ available: true, statements: [], header: { date: { iso, text: "t", format: "dd/mm/yyyy", ambiguous } } });
    expect(printedDate(p("2026-11-25", false), "2026-12-18")).toEqual({ text: "t", iso: "2026-11-25", other: null });
    expect(printedDate(p("2027-01-02", false), "2026-12-18")).toBeNull();
    // swapped reading in the future: nothing to ask
    expect(printedDate(p("2026-11-12", true), "2026-12-01")?.other).toBeNull();
    expect(printedDate({ available: false, statements: [], header: null }, "2026-12-18")).toBeNull();
  });
});
