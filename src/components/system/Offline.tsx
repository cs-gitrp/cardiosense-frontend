"use client";
/** Offline: registers the service worker (built site only), and says quietly when the connection drops or returns. */
import "./system.css";
import { useEffect, useState } from "react";

export function Offline() {
  const [state, setState] = useState<"online" | "offline" | "back">("online");
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (!navigator.onLine) setState("offline");
    let t = 0;
    const off = () => { window.clearTimeout(t); setState("offline"); };
    const on = () => { setState("back"); t = window.setTimeout(() => setState("online"), 3500); };
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    return () => { window.removeEventListener("offline", off); window.removeEventListener("online", on); window.clearTimeout(t); };
  }, []);
  if (state === "online") return null;
  return (
    <p role="status" className="cs-net" data-back={state === "back" || undefined}>
      {state === "offline" ? "Offline. Saved readings, the atlas and the playground still work; reading and CardioBot wait for a connection." : "Back online."}
    </p>
  );
}
