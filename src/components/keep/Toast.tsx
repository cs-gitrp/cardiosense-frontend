"use client";
import { useEffect, useState } from "react";
import "./keep.css";

export const UNDO_MS = 7000;

/** A short message at the bottom of the screen, with an optional action (Undo). It goes after a few seconds; the line
 *  under it shows how long is left, and pointing at it or tabbing to it holds it there. */
export function Toast({ message, action, onAction, onDone, ms = UNDO_MS }: {
  message: string; action?: string; onAction?: () => void; onDone: () => void; ms?: number;
}) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held) return;
    const id = setTimeout(onDone, ms);
    return () => clearTimeout(id);
  }, [message, ms, onDone, held]);
  return (
    <div role="status" className="kp-toast" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <span>{message}</span>
      {action && onAction && <button type="button" onClick={onAction}>{action}</button>}
      {!held && <i aria-hidden style={{ animationDuration: `${ms}ms` }} />}
    </div>
  );
}
