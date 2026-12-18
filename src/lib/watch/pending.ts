/**
 * Files chosen on /read that turned out to be watch ECGs: handed to the watch import page across a client-side
 * navigation (they never leave this tab's memory). Taken once.
 */
let pending: File[] | null = null;

export function setPendingWatchFiles(files: File[]) {
  pending = files.slice();
}

export function takePendingWatchFiles(): File[] | null {
  const f = pending;
  pending = null;
  return f;
}

/** Read without taking (render may run twice in development); clear once the page has them. */
export function peekPendingWatchFiles(): File[] | null {
  return pending;
}

export function clearPendingWatchFiles() {
  pending = null;
}
