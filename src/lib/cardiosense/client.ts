/**
 * The only way the app talks to the CardioSense API. Every failure becomes an `ApiError` whose `kind` the screens
 * turn into plain words and a next step (see `errorCopy`).
 */
import type {
  Analysis,
  ClinicalCard,
  ClinicalForm,
  ClinicalPrediction,
  Inspection,
  ModelInfo,
  Sample,
} from "./types";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");

export type ApiErrorKind =
  | "offline" // this device has no network
  | "unreachable" // the request never got an answer (server down, wrong address, blocked)
  | "timeout" // no answer in time (a sleeping server takes a while to wake)
  | "too_large" // 413
  | "invalid" // 422: the API explains what is wrong
  | "rate_limited" // 429
  | "not_found" // 404
  | "unavailable" // 503: the server runs but a model is not loaded
  | "server"; // anything else

export class ApiError extends Error {
  constructor(
    public kind: ApiErrorKind,
    message: string,
    public problems: string[] = [],
    public status: number | null = null,
    public retryAfterSeconds: number | null = null,
    /** The whole error body, for answers that carry more than a message (photo refusals: code, layouts, leads). */
    public body: Record<string, unknown> | null = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const TIMEOUTS = {
  /** Reading an ECG: a cold server loads every model first. */
  read: 120_000,
  quick: 30_000,
} as const;

type Fetch = typeof fetch;

export interface RequestOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  fetchImpl?: Fetch;
}

export async function request<T>(path: string, init: RequestInit = {}, opts: RequestOptions = {}): Promise<T> {
  const f = opts.fetchImpl ?? fetch;
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, opts.timeoutMs ?? TIMEOUTS.quick);
  const outer = opts.signal;
  const onOuterAbort = () => ctrl.abort();
  outer?.addEventListener("abort", onOuterAbort);
  let res: Response;
  try {
    res = await f(`${API_URL}${path}`, { ...init, signal: ctrl.signal });
  } catch (e) {
    if (outer?.aborted) throw e; // the caller cancelled: not an error to show
    if (timedOut) throw new ApiError("timeout", "The reading service did not answer in time.");
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw new ApiError("offline", "This device is offline.");
    }
    throw new ApiError("unreachable", "The reading service could not be reached.");
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", onOuterAbort);
  }
  if (res.ok) return (await res.json()) as T;
  let body: Record<string, unknown> = {};
  try {
    body = await res.json();
  } catch {
    /* not JSON: keep the status only */
  }
  throw apiErrorFrom(res.status, body, res.headers.get("retry-after"));
}

/** One error shape for every answer that is not 2xx, whichever transport fetched it. */
export function apiErrorFrom(status: number, raw: unknown, retryAfter: string | null = null): ApiError {
  const body = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  const message = str(body.error) || str(body.detail) || `The service answered ${status}.`;
  const problems = Array.isArray(body.problems) ? body.problems.filter((p): p is string => typeof p === "string") : [];
  const kind: ApiErrorKind =
    status === 413 ? "too_large"
    : status === 422 ? "invalid"
    : status === 429 ? "rate_limited"
    : status === 404 ? "not_found"
    : status === 503 ? "unavailable"
    : "server";
  const ra = Number(retryAfter);
  return new ApiError(kind, message, problems, status, Number.isFinite(ra) && ra > 0 ? ra : null, Object.keys(body).length ? body : null);
}

export function getHealth(opts?: RequestOptions) {
  return request<{ status: string; version: string }>("/health", {}, { timeoutMs: 15_000, ...opts });
}

export function getSamples(opts?: RequestOptions) {
  return request<Sample[]>("/v1/samples", {}, opts);
}

export function getSampleAnalysis(name: string, opts?: RequestOptions) {
  return request<Analysis>(`/v1/samples/${encodeURIComponent(name)}/analyze`, {}, { timeoutMs: TIMEOUTS.read, ...opts });
}

/** Whose heart it is, when the person says: their word wins over the file's, for this reading only. */
export interface Who { age?: number | null; sex?: "female" | "male" | null }
export function addWho(form: FormData, w: Who): FormData {
  if (w.age != null && Number.isFinite(w.age)) form.append("age", String(w.age));
  if (w.sex) form.append("sex", w.sex);
  return form;
}

export interface UploadOptions extends RequestOptions, Who {
  /** Sampling rate in Hz, when the file does not say. */
  fs?: number | null;
  /** Units of the values, when the file does not say ("mV", "uV"...). */
  units?: string | null;
}

function uploadBody(files: File[], o: UploadOptions): FormData {
  const form = new FormData();
  for (const f of files) form.append("files", f, f.name);
  if (o.fs != null && Number.isFinite(o.fs)) form.append("fs", String(o.fs));
  if (o.units) form.append("units", o.units);
  return addWho(form, o);
}

export function analyzeFiles(files: File[], o: UploadOptions = {}) {
  return request<Analysis>("/v1/ecg/analyze", { method: "POST", body: uploadBody(files, o) }, { timeoutMs: TIMEOUTS.read, ...o });
}

export function inspectFiles(files: File[], o: UploadOptions = {}) {
  return request<Inspection>("/v1/ecg/inspect", { method: "POST", body: uploadBody(files, o) }, { timeoutMs: TIMEOUTS.read, ...o });
}

export function getModels(opts?: RequestOptions) {
  return request<ModelInfo[]>("/v1/models", {}, { timeoutMs: TIMEOUTS.read, ...opts });
}

export function getClinicalForm(opts?: RequestOptions) {
  return request<ClinicalForm>("/v1/clinical/form", {}, opts);
}

export function predictClinical(form: Record<string, string | number>, opts?: RequestOptions) {
  return request<ClinicalPrediction>(
    "/v1/clinical/predict",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) },
    opts,
  );
}

/** Break it yourself: a demo ECG with chosen damage, read the normal way (POST /v1/ecg/perturb). */
export interface Damage {
  white_noise_mV?: number;
  mains_50hz_mV?: number;
  emg_burst_mV?: number;
  wander_mV?: number;
  leads_off?: string[];
  leads_missing?: string[];
  swap?: "LA-RA" | "RA-LL" | "LA-LL" | null;
}

export function perturbDemo(sample: string, damage: Damage, seed = 0, opts?: RequestOptions) {
  return request<Analysis & { perturbation: { sample: string; seed: number; damage: Damage } }>(
    "/v1/ecg/perturb",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sample, damage, seed }) },
    { timeoutMs: TIMEOUTS.read, ...opts },
  );
}

/** Watch ECGs (Apple CSVs, watch PDFs): one batch of at most 200 files, under 25 MB in all. */
export function postWatchFiles<T>(files: File[], opts?: RequestOptions) {
  const form = new FormData();
  for (const f of files) form.append("files", f, f.name);
  return request<T>("/v1/ecg/watch", { method: "POST", body: form }, { timeoutMs: TIMEOUTS.read, ...opts });
}

/** The watch beat classifier's card (AAMI test numbers) and the sources of the "why Inconclusive" rules. */
export function getWatchModel<T>(opts?: RequestOptions) {
  return request<T>("/v1/watch/model", {}, opts);
}

export function getClinicalCard(opts?: RequestOptions) {
  return request<ClinicalCard>("/v1/clinical/model", {}, opts);
}

/** Plain words for an error, and what to do next. */
export function errorCopy(e: unknown): { title: string; detail: string; retry: boolean } {
  if (!(e instanceof ApiError)) {
    return { title: "Something went wrong", detail: "Try again. If it keeps happening, reload the page.", retry: true };
  }
  switch (e.kind) {
    case "offline":
      return { title: "You're offline", detail: "Reconnect to the internet, then try again.", retry: true };
    case "unreachable":
      return {
        title: "The reading service isn't answering",
        detail: "It may be restarting or asleep. Try again in a minute; the saved example reading still works meanwhile.",
        retry: true,
      };
    case "timeout":
      return {
        title: "This is taking longer than usual",
        detail: "A server that has been asleep loads its models first, which can take a minute or two. Try again.",
        retry: true,
      };
    case "too_large":
      return { title: "That file is too large", detail: e.message + " Upload one ECG at a time.", retry: false };
    case "invalid":
      return { title: "This file couldn't be read", detail: e.message, retry: false };
    case "rate_limited":
      return {
        title: "Too many readings in a short time",
        detail: `Wait ${e.retryAfterSeconds ? `${e.retryAfterSeconds} seconds` : "a minute"}, then try again.`,
        retry: true,
      };
    case "not_found":
      return { title: "Not found", detail: e.message, retry: false };
    case "unavailable":
      return { title: "The model isn't loaded on the server", detail: e.message + " Try again later.", retry: true };
    default:
      return { title: "The service had a problem", detail: e.message, retry: true };
  }
}
