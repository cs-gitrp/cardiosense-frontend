"use client";
import { useEffect } from "react";

export const UNDO_MS = 7000;

/** A short message at the bottom of the screen, with an optional action (Undo). Goes after a few seconds. */
export function Toast({ message, action, onAction, onDone, ms = UNDO_MS }: {
  message: string; action?: string; onAction?: () => void; onDone: () => void; ms?: number;
}) {
  useEffect(() => {
    const id = setTimeout(onDone, ms);
    return () => clearTimeout(id);
  }, [message, ms, onDone]);
  return (
    <div role="status" className="fixed inset-x-3 bottom-4 z-[65] mx-auto flex max-w-md items-center justify-between gap-3 rounded-[12px] bg-ink px-4 py-3 text-sm text-[color:var(--bg)] shadow-2">
      <span className="min-w-0 break-words">{message}</span>
      {action && onAction && (
        <button type="button" onClick={onAction} className="shrink-0 rounded-[8px] px-2 py-1 font-semibold underline underline-offset-2 hover:opacity-80">{action}</button>
      )}
    </div>
  );
}
