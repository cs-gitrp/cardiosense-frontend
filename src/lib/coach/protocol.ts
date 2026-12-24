/** What the page and the coach's two workers say to each other. */
import type { Reading } from "./checks";
import type { CoachBundle, ModelReading } from "./score";

/** `still`: a photo rather than a live frame (nothing to compare it with, so steadiness does not count). */
export type ChecksRequest = { type: "frame"; id: number; at: number; bitmap: ImageBitmap; still?: boolean };
export type ChecksReply = { type: "reading"; id: number; reading: Reading; ms: number } | { type: "error"; id: number; message: string };

export type ModelRequest = { type: "load"; base: string } | { type: "frame"; id: number; at: number; bitmap: ImageBitmap };
export type ModelReply =
  | { type: "ready"; bundle: CoachBundle; loadMs: number }
  /** No model on this site (or it failed its checksum): the coach goes on with its classical checks. */
  | { type: "absent"; reason: string }
  | { type: "fetching"; bytes: number }
  | { type: "reading"; id: number; reading: ModelReading }
  | { type: "error"; id: number; message: string };
