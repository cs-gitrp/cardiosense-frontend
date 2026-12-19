"use client";
import { useEffect, useRef, useState } from "react";

/** One limit: a line runs in from the edge of the page and stops. Touch it and the pen tries again, and stops again. */
export function Stop({ id, children }: { id: string; children: React.ReactNode }) {
  const ref = useRef<HTMLLIElement>(null), [seen, setSeen] = useState(false), [tries, setTries] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { rootMargin: "0px 0px -22% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <li id={id} ref={ref} className="lim" data-seen={seen ? "" : undefined} onPointerEnter={() => setTries((n) => n + 1)}>
      <div className="lim-line" aria-hidden><i /><b key={tries} data-again={tries ? "" : undefined} /></div>
      {children}
    </li>
  );
}
