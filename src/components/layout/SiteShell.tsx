"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

// The home page brings its own header and footer. So does its first palette at /clean, which exists only while developing.
export const BARE = process.env.NODE_ENV === "production" ? ["/"] : ["/", "/clean"];
const BEAT = "M0 30 H300 C315 30 318 22 330 22 C342 22 345 30 360 30 H385 L392 36 L406 2 L420 48 L428 30 H455 C478 30 486 14 506 14 C526 14 532 30 552 30 H1000";

/** Every page gets the site's header, main column and footer. Moving between pages, one pen stroke (a beat) runs across the top. */
export default function SiteShell({ nav, footer, children }: { nav: React.ReactNode; footer: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname();
  const first = useRef(path);
  const [stroke, setStroke] = useState<string | null>(null);
  useEffect(() => {
    if (first.current === path) return;
    first.current = "";
    setStroke(path);
    const id = setTimeout(() => setStroke(null), 1300);
    return () => clearTimeout(id);
  }, [path]);
  if (BARE.includes(path)) return <>{children}</>;
  return (
    <>
      {stroke && (
        <svg key={stroke} className="cs-stroke" viewBox="0 0 1000 50" preserveAspectRatio="none" aria-hidden>
          <path d={BEAT} pathLength={100} vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      {nav}
      <main id="main" tabIndex={-1} className="cs-main">
        <div key={path} className="cs-page">{children}</div>
      </main>
      {footer}
    </>
  );
}
