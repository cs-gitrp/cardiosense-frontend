/**
 * Reading a photo, scan or PDF of a paper ECG (POST /v1/ecg/image): the request, the refusals, the overlay geometry,
 * the paper translator's rows and the printed date. Pure where it can be, so every rule is tested.
 */
import { API_URL, ApiError, addWho, apiErrorFrom, type RequestOptions, type Who } from "./client";
import type { Analysis } from "./types";

// ── the answer ───────────────────────────────────────────────────

export type Pt = [number, number];
export type LeadLevel = "full" | "partial" | "little" | "not_found" | "unknown";
export type PhotoLayout = "3x4" | "6x2" | "12x1" | "6x1";
export const LAYOUTS: readonly PhotoLayout[] = ["3x4", "6x2", "12x1"];

export interface LeadQuality { recovered: number | null; confidence: number | null; level: LeadLevel }

export interface PhotoImage {
  width: number;
  height: number;
  kind: "png" | "jpeg" | "webp" | "heic" | "pdf" | string;
  layout: PhotoLayout | "unknown" | string;
  layout_detail?: { tool_layout?: string; matching_cost?: number | null; lead_labels_found?: number; picked_by_person?: string | null };
  rotation?: { turned_90?: boolean; upside_down?: boolean; perspective_corrected?: boolean };
  scale?: { px_per_mm?: number | null; mm_per_s?: number; mm_per_mV?: number; seconds?: number; measured_seconds?: number | null };
  leads: Record<string, { boxes: Pt[][]; traces: Pt[][] }>;
  quality?: {
    what?: string;
    leads?: Record<string, LeadQuality>;
    accuracy_by_image_kind?: { source?: string; n_records_per_kind?: number; median_snr_db?: Record<string, number> };
  };
  digitiser?: { tool?: string; commit?: string; licence?: string; seconds?: number; device?: string };
}

export interface CallBeside { code: string; name: string; call: "likely" | "unlikely" | "can't tell" | null; probability: number | null }

export interface Overrule {
  source: string;
  rate?: number | null;
  says: string;
  reference?: string;
  reference_status?: "secondary" | "primary" | string;
  /** The public page the numbers come from. */
  url?: string | null;
}

const PAPERS: Record<string, { reference: string; url: string }> = {
  ge12sl_159630: { url: "https://doi.org/10.1093/ehjdh/ztaf119",
    reference: "Chiu IM, Sahashi Y, Torbati SS, Chugh SS, Ouyang D. Factors associated with physician modifications to automated ECG interpretations. European Heart Journal - Digital Health, 2025." },
  weill_cornell_rhythm: { url: "https://news.weill.cornell.edu/news/2005/08/computerized-electrocardiogram-rhythm-errors-common-newyork-presbyterianweill-cornell-study-finds",
    reference: "Poon K, Okin PM, Kligfield P. Diagnostic performance of a computer-based ECG rhythm algorithm. Journal of Electrocardiology, 2005; 38: 235-238. The link is the hospital’s own summary." },
};

/** How often doctors change this line, with the study it comes from. Photos read before 30 December 2026 carry no link
 *  and two sentences that said more than the studies do; they get the study's own words. */
export function withStudy(o: Overrule | null | undefined): Overrule | null {
  if (!o) return null;
  const paper = PAPERS[o.source];
  if (o.url || !paper) return o;
  const says = /most often ADDED/i.test(o.says) ? "Doctors added prolonged QT to 5.6% of GE 12SL reports: the machine can miss it, so its absence on a printout is not reassurance."
    : /^Paced rhythms made up 45\.7%/.test(o.says) ? "In one hospital study, 45.7% of the computer’s wrong rhythm statements were in people with pacemakers." : o.says;
  return { ...o, ...paper, says, reference_status: "primary" };
}

export interface PrintedStatement {
  text: string;
  matched: string | null;
  ptbxl: string | null;
  plain: { en: string; hinglish: string } | null;
  machine_unsure: string | null;
  match_score?: number;
  overrule: Overrule | null;
  urgent: boolean;
  our_call?: CallBeside | null;
  parts?: PrintedStatement[];
}

export type PrintedField = "heart_rate_bpm" | "pr_ms" | "qrs_ms" | "qt_ms" | "qtc_ms" | "qrs_axis_deg";

export interface MeasuredVsPrinted {
  field: PrintedField | string;
  printed: number | null;
  ours: number | null;
  difference: number | null;
  tolerance: string;
  flag: boolean;
  note: string | null;
}

export interface PrintedDate { iso: string; text: string; format: string; ambiguous: boolean }

export interface Printout {
  available: boolean;
  reason?: string;
  text_source?: string;
  engine?: string;
  lines_read?: number;
  header: {
    date?: PrintedDate | null;
    time?: string | null;
    age_years?: number | null;
    sex?: "m" | "f" | null;
    heart_rate_bpm?: number | null;
    pr_ms?: number | null;
    qrs_ms?: number | null;
    qt_ms?: number | null;
    qtc_ms?: number | null;
    axes_deg?: { p?: number | null; qrs?: number | null; t?: number | null } | null;
  } | null;
  statements: PrintedStatement[];
  unmatched?: number;
  general_overrule?: Overrule | null;
  measured_vs_printed?: MeasuredVsPrinted[];
  note?: string;
}

export interface PhotoTimings { digitiser_s: number; text_s: number; reading_s: number; total_s: number }

export interface PhotoAnalysis extends Analysis {
  image: PhotoImage;
  printout: Printout;
  timings?: PhotoTimings;
}

export function isPhotoAnalysis(a: Analysis | null | undefined): a is PhotoAnalysis {
  const im = (a as Partial<PhotoAnalysis> | null)?.image;
  return !!im && typeof im === "object" && typeof im.width === "number" && typeof im.height === "number" && !!im.leads;
}

// ── which files go here ──────────────────────────────────────────

/** What the photo reader takes (the server decodes; HEIC only where its decoder is installed). */
export const PHOTO_EXT = [".png", ".jpg", ".jpeg", ".heic", ".heif", ".webp", ".pdf"] as const;
export const PHOTO_MAX_BYTES = 20 * 1024 * 1024;

const ext = (name: string) => {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i).toLowerCase();
};
export const isPhotoFile = (f: { name: string }) => (PHOTO_EXT as readonly string[]).includes(ext(f.name));
export const isPdf = (f: { name: string; type?: string }) => ext(f.name) === ".pdf" || f.type === "application/pdf";

export type PhotoCheck = { ok: true } | { ok: false; kind: "many" | "mixed" | "too_large" | "format" };

/** What the browser can say before sending: one picture or PDF at a time, at most 20 MB, a format the server reads. */
export function checkPhoto(files: { name: string; size: number }[]): PhotoCheck {
  const pics = files.filter(isPhotoFile);
  if (files.some((f) => !isPhotoFile(f)) && pics.length) return { ok: false, kind: "mixed" };
  if (pics.length > 1) return { ok: false, kind: "many" };
  if (!pics.length) return { ok: false, kind: "format" };
  if (pics[0].size > PHOTO_MAX_BYTES) return { ok: false, kind: "too_large" };
  return { ok: true };
}

// ── the request ──────────────────────────────────────────────────

/** Up to five minutes: the digitiser takes about a minute per page on a CPU, two for a phone photo. */
export const PHOTO_TIMEOUT_MS = 300_000;

export function photoForm(file: File, layout?: string | null, who: Who = {}): FormData {
  const form = new FormData();
  form.append("file", file, file.name);
  if (layout) form.append("layout", layout);
  return addWho(form, who);
}

export interface PhotoOptions extends Pick<RequestOptions, "signal" | "timeoutMs">, Who {
  layout?: PhotoLayout | null;
  /** 0-1 while the bytes go up; then null while the server works. */
  onUpload?: (fraction: number | null) => void;
  /** Tests give a fake XMLHttpRequest. */
  xhr?: () => XMLHttpRequest;
}

/**
 * Sends one photo or PDF. XMLHttpRequest rather than fetch, because only it reports upload progress: the step a
 * person can actually watch. Errors become the same ApiError the rest of the app uses (with the refusal's body).
 */
export function readPhoto(file: File, o: PhotoOptions = {}): Promise<PhotoAnalysis> {
  return new Promise((resolve, reject) => {
    const x = o.xhr ? o.xhr() : new XMLHttpRequest();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; x.abort(); }, o.timeoutMs ?? PHOTO_TIMEOUT_MS);
    const onAbort = () => x.abort();
    o.signal?.addEventListener("abort", onAbort);
    const done = () => { clearTimeout(timer); o.signal?.removeEventListener("abort", onAbort); };
    x.open("POST", `${API_URL}/v1/ecg/image`);
    x.responseType = "text";
    x.upload?.addEventListener("progress", (e) => { if (e.lengthComputable && e.total) o.onUpload?.(Math.min(1, e.loaded / e.total)); });
    x.upload?.addEventListener("load", () => o.onUpload?.(null));
    x.addEventListener("load", () => {
      done();
      let body: unknown = null;
      try { body = JSON.parse(x.responseText); } catch { /* not JSON */ }
      if (x.status >= 200 && x.status < 300 && body) { resolve(body as PhotoAnalysis); return; }
      // read Retry-After only when the server exposed it (asking for a hidden header logs a browser error)
      const ra = /^retry-after:/im.test(x.getAllResponseHeaders?.() ?? "") ? x.getResponseHeader("retry-after") : null;
      reject(apiErrorFrom(x.status || 500, body, ra));
    });
    const fail = () => {
      done();
      if (o.signal?.aborted) reject(new DOMException("cancelled", "AbortError"));
      else if (timedOut) reject(new ApiError("timeout", "The reading service did not answer in time."));
      else if (typeof navigator !== "undefined" && navigator.onLine === false) reject(new ApiError("offline", "This device is offline."));
      else reject(new ApiError("unreachable", "The reading service could not be reached."));
    };
    x.addEventListener("error", fail);
    x.addEventListener("abort", fail);
    x.addEventListener("timeout", fail);
    x.send(photoForm(file, o.layout, o));
  });
}

// ── refusals ─────────────────────────────────────────────────────

export type PhotoRefusalCode =
  | "unsupported" | "not_image" | "too_large" | "not_ecg" | "layout_unknown" | "unreadable"
  | "digitiser_failed" | "digitiser_unavailable";
export const REFUSAL_CODES: readonly PhotoRefusalCode[] = [
  "unsupported", "not_image", "too_large", "not_ecg", "layout_unknown", "unreadable", "digitiser_failed", "digitiser_unavailable",
];
/** How many retake tips each refusal has in the messages (photo.why.<code>.t1...). */
export const REFUSAL_TIPS: Record<PhotoRefusalCode, number> = {
  unsupported: 2, not_image: 2, too_large: 2, not_ecg: 3, layout_unknown: 2, unreadable: 3, digitiser_failed: 2, digitiser_unavailable: 2,
};

export interface PhotoRefusal {
  code: PhotoRefusalCode;
  /** The server's words, kept as written. */
  said: string;
  layouts: PhotoLayout[];
  /** unreadable: how much of each lead was traced. */
  leads: Record<string, LeadQuality> | null;
  /** Did the reader find lead labels (I, aVR, V3...) on the page? Null from a server that does not say. When false,
   *  the picture may not be a printout at all, so the words and the layout choice say so. */
  ecgFound: boolean | null;
  /** unreadable only: "too_small" (refused on its size, nothing examined) or "too_little_traced". */
  reason: string | null;
  status: number | null;
}

/** A photo refusal from an error, or null for anything else (network, rate limit...: the usual error card). */
export function photoRefusal(e: unknown): PhotoRefusal | null {
  if (!(e instanceof ApiError)) return null;
  const b = e.body ?? {};
  let code = typeof b.code === "string" ? b.code : null;
  // the endpoint's own checks answer before the photo code runs: a 413 or an empty file have no code
  if (!code && e.kind === "too_large") code = "too_large";
  if (!code || !(REFUSAL_CODES as readonly string[]).includes(code)) return null;
  const layouts = Array.isArray(b.layouts) ? (b.layouts.filter((l) => (LAYOUTS as readonly string[]).includes(String(l))) as PhotoLayout[]) : [];
  const leads = b.leads && typeof b.leads === "object" ? (b.leads as Record<string, LeadQuality>) : null;
  // absent means the page was never examined for lead labels, not that none were found
  const ecgFound = typeof b.ecg_found === "boolean" ? b.ecg_found : null;
  const reason = typeof b.reason === "string" ? b.reason : null;
  return { code: code as PhotoRefusalCode, said: e.message, layouts: code === "layout_unknown" && !layouts.length ? [...LAYOUTS] : layouts, leads, ecgFound, reason, status: e.status };
}

// ── overlay geometry ─────────────────────────────────────────────

export type Turn = 0 | 90 | 180 | 270;

export interface View { w: number; h: number; turn: Turn }

/** The size of the picture once turned. */
export function turnedSize(w: number, h: number, turn: Turn): { w: number; h: number } {
  return turn === 90 || turn === 270 ? { w: h, h: w } : { w, h };
}

/** A point in the uploaded image's pixels -> the same point in the turned picture's pixels (clockwise turns). */
export function turnPoint([x, y]: Pt, { w, h, turn }: View): Pt {
  switch (turn) {
    case 90: return [h - y, x];
    case 180: return [w - x, h - y];
    case 270: return [y, w - x];
    default: return [x, y];
  }
}

/** A point in image pixels -> CSS pixels in a picture `displayWidth` wide (turned first). */
export function toDisplay(p: Pt, v: View, displayWidth: number): Pt {
  const t = turnPoint(p, v);
  const s = displayWidth / turnedSize(v.w, v.h, v.turn).w;
  return [t[0] * s, t[1] * s];
}

/** The SVG transform that draws image-pixel content turned, inside a viewBox of the turned size. */
export function turnTransform({ w, h, turn }: View): string {
  switch (turn) {
    case 90: return `translate(${h} 0) rotate(90)`;
    case 180: return `translate(${w} ${h}) rotate(180)`;
    case 270: return `translate(0 ${w}) rotate(270)`;
    default: return "";
  }
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** An SVG path through the points; each traced piece is its own subpath, so a gap stays a gap. */
export function tracePath(pieces: Pt[][]): string {
  return pieces.filter((p) => p.length > 1).map((p) => `M${p.map(([x, y]) => `${r1(x)} ${r1(y)}`).join("L")}`).join("");
}

/** Where a lead's label goes: the top-left corner of its first box, in the turned picture (so text stays upright). */
export function labelAt(box: Pt[], v: View): Pt | null {
  if (!box?.length) return null;
  const pts = box.map((p) => turnPoint(p, v));
  return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))];
}

/**
 * The turn that shows the page upright: time runs left to right on a printout, so the longest traced line (the
 * rhythm strip, else any lead) should run towards +x. Null when nothing was traced.
 */
export function uprightTurn(leads: PhotoImage["leads"]): Turn | null {
  let best: { dx: number; dy: number; len: number } | null = null;
  for (const l of Object.values(leads ?? {})) {
    for (const piece of l.traces ?? []) {
      if (piece.length < 2) continue;
      const [x0, y0] = piece[0], [x1, y1] = piece[piece.length - 1];
      const len = Math.hypot(x1 - x0, y1 - y0);
      if (!best || len > best.len) best = { dx: x1 - x0, dy: y1 - y0, len };
    }
  }
  if (!best || best.len === 0) return null;
  const ang = (Math.atan2(best.dy, best.dx) * 180) / Math.PI; // direction of time in the image
  // turn the picture clockwise by T: a direction at angle a ends at a + T; we want it at 0
  const t = ((Math.round(-ang / 90) * 90) % 360 + 360) % 360;
  return t as Turn;
}

// ── how much was traced; how good photos are ─────────────────────

export const LEVEL_ORDER: LeadLevel[] = ["full", "partial", "little", "not_found", "unknown"];

export function leadLevels(im: PhotoImage, leads: string[]): { lead: string; q: LeadQuality }[] {
  return leads.map((lead) => ({
    lead,
    q: im.quality?.leads?.[lead] ?? { recovered: null, confidence: null, level: im.leads?.[lead]?.traces?.length ? "unknown" : "not_found" },
  }));
}

/** The leads that hardly came through: under half of the printed line traced, or never found on the page. */
export interface Weak { little: string[]; missing: string[] }
export const TWELVE = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];
export function weakLeads(im: PhotoImage): Weak | null {
  const l = leadLevels(im, TWELVE);
  const little = l.filter((x) => x.q.level === "little").map((x) => x.lead), missing = l.filter((x) => x.q.level === "not_found").map((x) => x.lead);
  return little.length + missing.length ? { little, missing } : null;
}
/** Enough missing (a quarter of the page), or nothing read at all: worth saying next to the answer, not only by the picture. */
export const worthAgain = (w: Weak | null, status: string): w is Weak => !!w && (status === "refused" || w.little.length + w.missing.length >= 3);

/** The piece of the turned picture a lead's boxes sit on, with a little room around it. Null without a box. */
export function cropOf(boxes: Pt[][], v: View): { x: number; y: number; w: number; h: number } | null {
  const pts = boxes.flat().map((p) => turnPoint(p, v));
  if (pts.length < 3) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), bw = Math.max(...xs) - x0, bh = Math.max(...ys) - y0;
  if (!(bw > 0 && bh > 0)) return null;
  const px = bw * 0.04, py = bh * 0.12, s = turnedSize(v.w, v.h, v.turn);
  const x = Math.max(0, x0 - px), y = Math.max(0, y0 - py);
  return { x, y, w: Math.min(s.w, x0 + bw + px) - x, h: Math.min(s.h, y0 + bh + py) - y };
}

/** Measured 18 Dec 2026 (ml/results/photo_e2e_kaggle.json): used when an answer does not carry the table. */
export const KIND_SNR_FALLBACK: Record<string, number> = {
  "clean render": 19.6, PDF: 19.1, "photo of a monitor": 11.9, "colour scan": 6.9, "crumpled paper": 6.6, "phone photo": 0.0,
};
export const KIND_EVIDENCE = {
  file: "ml/results/photo_e2e_kaggle.json",
  url: "https://github.com/cs-gitrp/cardiosense-backend/blob/rebuild/phase-0/ml/results/photo_e2e_kaggle.json",
  perKind: 4,
  confidenceSpearman: -0.18,
  leads: 288,
  pages: 24,
} as const;

export type ImageKind = "clean render" | "PDF" | "photo of a monitor" | "colour scan" | "crumpled paper" | "phone photo";
export const IMAGE_KINDS: readonly ImageKind[] = ["clean render", "PDF", "colour scan", "phone photo", "photo of a monitor", "crumpled paper"];

/** The measured median SNR per kind of image, best first. */
export function accuracyTable(im: PhotoImage | null): { kind: string; snr: number }[] {
  const t = im?.quality?.accuracy_by_image_kind?.median_snr_db;
  const src = t && Object.keys(t).length ? t : KIND_SNR_FALLBACK;
  return Object.entries(src).filter(([, v]) => Number.isFinite(v)).map(([kind, snr]) => ({ kind, snr })).sort((a, b) => b.snr - a.snr);
}

/** The kind we can know without guessing: a PDF is a PDF. Anything else the person says. */
export function knownKind(im: PhotoImage | null): ImageKind | null {
  return im?.kind === "pdf" ? "PDF" : null;
}

/** SNR in dB -> how large the tracing error is against the signal (amplitude ratio): 20 dB -> 0.1, 0 dB -> 1. */
export const errorRatio = (snrDb: number) => Math.pow(10, -snrDb / 20);

/** Three honest bands for plain words, from the error ratio: within ~a sixth, within ~half, about as large. */
export function snrBand(snrDb: number): "close" | "rough" | "poor" {
  return snrDb >= 15 ? "close" : snrDb >= 5 ? "rough" : "poor";
}

// ── the paper translator ─────────────────────────────────────────

export interface TranslatorRow {
  text: string;
  plain: string | null;
  matched: boolean;
  unsure: string | null;
  urgent: boolean;
  overrule: Overrule | null;
  ours: CallBeside | null;
  /** "Sinus rhythm with 1st degree A-V block": each part read on its own. */
  parts: TranslatorRow[];
}

function row(s: PrintedStatement, lang: "en" | "hinglish"): TranslatorRow {
  const parts = (s.parts ?? []).map((p) => row(p, lang));
  return {
    text: s.text,
    plain: s.plain ? s.plain[lang] || s.plain.en : null,
    matched: !!s.matched,
    unsure: s.machine_unsure,
    urgent: !!s.urgent || parts.some((p) => p.urgent),
    overrule: withStudy(s.overrule),
    ours: s.our_call ?? null,
    parts,
  };
}

export function translatorRows(p: Printout | null | undefined, lang: "en" | "hinglish"): TranslatorRow[] {
  if (!p?.available) return [];
  return (p.statements ?? []).filter((s) => s && typeof s.text === "string" && s.text.trim()).map((s) => row(s, lang));
}

export const anyUrgent = (rows: TranslatorRow[]) => rows.some((r) => r.urgent);

/** The rows where the printed number and ours differ by more than the rule allows. */
export function flaggedFields(p: Printout | null | undefined): MeasuredVsPrinted[] {
  return (p?.measured_vs_printed ?? []).filter((r) => r.flag);
}

// ── the printed date, for My heart ───────────────────────────────

export interface DateChoice {
  /** What the printout says, as printed. */
  text: string;
  /** The reading the server chose (day first, the Indian order). */
  iso: string;
  /** When both orders are valid dates: the other one, to ask which. */
  other: string | null;
}

/** The printed date and, when the order is ambiguous (05-03-24), the other reading of it. Dates after today are dropped. */
export function printedDate(p: Printout | null | undefined, today: string): DateChoice | null {
  const d = p?.available ? p.header?.date : null;
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d.iso) || d.iso > today) return null;
  let other: string | null = null;
  if (d.ambiguous) {
    const [y, m, day] = d.iso.split("-");
    const swapped = `${y}-${day}-${m}`;
    const ok = Number(day) <= 12 && swapped !== d.iso && !Number.isNaN(Date.parse(`${swapped}T12:00:00`)) && swapped <= today;
    other = ok ? swapped : null;
  }
  return { text: d.text, iso: d.iso, other };
}

/** "1.2 MB" for the keep-the-photo question. */
export const photoBytesLabel = (b: number) => (b < 1e6 ? `${Math.max(1, Math.round(b / 1000))} KB` : `${(b / 1e6).toFixed(1)} MB`);
