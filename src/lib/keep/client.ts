/**
 * The one store per page: IndexedDB when the browser allows it, memory otherwise (and the screens say so).
 * Changes are announced to this tab and to other open tabs, so every list stays current.
 */
import { idbBackend, memoryBackend, openDb } from "./backend";
import { KeepStore } from "./store";

let pending: Promise<KeepStore> | null = null;
const listeners = new Set<() => void>();
let channel: BroadcastChannel | null = null;

function connect() {
  if (channel || typeof BroadcastChannel === "undefined") return;
  channel = new BroadcastChannel("cardiosense-keep");
  channel.onmessage = () => listeners.forEach((l) => l());
}

export function getKeepStore(): Promise<KeepStore> {
  if (!pending) {
    pending = (async () => {
      try {
        if (typeof indexedDB === "undefined") throw new Error("no IndexedDB");
        return new KeepStore(idbBackend(await openDb()));
      } catch {
        return new KeepStore(memoryBackend());
      }
    })();
  }
  return pending;
}

/** Tests put an in-memory store in place. */
export function setKeepStore(s: KeepStore | null) {
  pending = s ? Promise.resolve(s) : null;
}

export function onKeepChange(fn: () => void): () => void {
  connect();
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function announceKeepChange() {
  listeners.forEach((l) => l());
  channel?.postMessage("changed");
}

/** Ask the browser not to clear saved readings when space runs low. Harmless if refused. */
export function askToPersist() {
  try { void navigator.storage?.persist?.(); } catch { /* not offered */ }
}
