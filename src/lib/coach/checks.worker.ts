/// <reference lib="webworker" />
/** The classical checks off the main thread, so the viewfinder never stutters. */
import { offscreen } from "./cut";
import type { ChecksReply, ChecksRequest } from "./protocol";
import { FrameReader } from "./reader";

declare const self: DedicatedWorkerGlobalScope;
const reader = new FrameReader(offscreen);

self.onmessage = (e: MessageEvent<ChecksRequest>) => {
  const { id, bitmap, at, still } = e.data, t0 = performance.now();
  let reply: ChecksReply;
  try {
    const reading = reader.read(bitmap, bitmap.width, bitmap.height, at, still);
    reply = { type: "reading", id, reading, ms: performance.now() - t0 };
  } catch (err) {
    reply = { type: "error", id, message: err instanceof Error ? err.message : String(err) };
  } finally {
    bitmap.close();
  }
  self.postMessage(reply);
};
