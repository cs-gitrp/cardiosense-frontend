/**
 * Talking to the guide. The reading goes with every message (or, for a demo, only its id): the server keeps nothing.
 * The trace (`display`, about half a megabyte) is left out: the guide answers from the reading's facts, not samples.
 */
import { request, TIMEOUTS, type RequestOptions } from "../cardiosense/client";
import type { Analysis } from "../cardiosense/types";
import type { Lang, Lens } from "../prefs/prefs";
import type { AppointmentResult, ChatRequest, GuideAnswer, GuideMessage, GuideStatus, Tapped } from "./types";

/** What the guide reads: a demo the server has (sent by id), or the reading itself (an upload, a saved reading). */
export type GuideSource = { kind: "demo"; id: string; analysis: Analysis } | { kind: "reading"; analysis: Analysis };

/** No reading attached: a conversation about hearts, habits and this site. */
export type GuideTopic = GuideSource | "general";

export const MAX_MESSAGES = 30;
export const MAX_CHARS = 2000;

/** The reading without its trace; the server needs only the facts. */
export function readingForGuide(a: Analysis): Record<string, unknown> {
  // the signal, and a photo reading's overlay geometry (hundreds of KB of points), mean nothing to the guide;
  // the printout's statements and header stay, so it can talk about them
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { display, image, timings, ...rest } = a as Analysis & Record<string, unknown>;
  return rest;
}

function sourceFields(src: GuideSource): Pick<ChatRequest, "reading_id" | "reading"> {
  return src.kind === "demo" ? { reading_id: src.id } : { reading: readingForGuide(src.analysis) };
}

/** The request for one turn. `lang` is the site's language: the server answers in the language the person wrote in
 * and falls back to this when it cannot tell (a chip, "ok"). */
export function buildChatBody(src: GuideTopic, messages: GuideMessage[], lens: Lens, lang: Lang, tapped?: Tapped | null, page?: string): ChatRequest {
  const clean = messages
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, MAX_CHARS) }))
    .filter((m) => m.content)
    .slice(-MAX_MESSAGES);
  const body: ChatRequest = { ...(src === "general" ? {} : sourceFields(src)), messages: clean, lens, language: lang };
  if (src === "general" && page) body.page = page.slice(0, 80);
  if (tapped && src !== "general") {
    body.tapped = {
      lead: tapped.lead.slice(0, 4),
      t_ms: tapped.t_ms == null || !Number.isFinite(tapped.t_ms) ? null : Math.max(0, Math.min(600_000, Math.round(tapped.t_ms))),
      wave: tapped.wave,
    };
  }
  return body;
}

const json = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export function guideStatus(opts?: RequestOptions) {
  return request<GuideStatus>("/v1/guide/status", {}, opts);
}

export function guideChat(body: ChatRequest, opts?: RequestOptions) {
  // a model call, a stricter retry and a fallback can take a while on free tiers; a cold server longer
  return request<GuideAnswer>("/v1/guide/chat", json(body), { timeoutMs: TIMEOUTS.read, ...opts });
}

export function guideAppointment(src: GuideSource, lens: Lens, lang: Lang, opts?: RequestOptions) {
  return request<AppointmentResult>("/v1/guide/appointment", json({ ...sourceFields(src), lens, language: lang }), {
    timeoutMs: TIMEOUTS.read,
    ...opts,
  });
}
