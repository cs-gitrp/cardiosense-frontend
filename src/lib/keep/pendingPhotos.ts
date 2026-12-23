/** Several printouts chosen on /read, handed to /my-heart/photos across a client-side navigation (they never leave
 *  this tab's memory). Same shape as lib/watch/pending.ts. */
let pending: File[] | null = null;
export function setPendingPhotoFiles(files: File[]) { pending = files.slice(); }
/** Read without taking (render may run twice in development); clear once the page has them. */
export function peekPendingPhotoFiles(): File[] | null { return pending; }
export function clearPendingPhotoFiles() { pending = null; }
