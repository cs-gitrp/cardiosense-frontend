"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { scrollIntent } from "@/lib/scrollIntent";
import { Mark } from "@/components/brand/Mark";
import { LensSwitch, ThemeSwitch } from "@/components/prefs/Switches";
import { NAV_LINKS, ROOMS } from "./links";

const under = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/** The site's header: the home's own, plus the reading depth (Me, Learner, Clinician) and an index of every room.
 *  It steps aside while you read down and returns when you turn back. */
export default function Nav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [away, setAway] = useState(false);
  const [solid, setSolid] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => { setOpen(false); setAway(false); }, [pathname]);
  useEffect(() => {
    const intent = scrollIntent();
    let raf = 0;
    const on = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const y = window.scrollY;
        setSolid(y > 12);
        const dir = intent();
        if (y < 160) setAway(false); else if (dir) setAway(dir > 0);
      });
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => { window.removeEventListener("scroll", on); cancelAnimationFrame(raf); };
  }, []);

  const close = useCallback(() => { setOpen(false); button.current?.focus(); }, []);
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement, was = root.style.overflow;
    root.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key !== "Tab" || !sheet.current) return;
      // the index is a layer over the page: Tab stays between it and the button that opened it
      const stops = [button.current!, ...Array.from(sheet.current.querySelectorAll<HTMLElement>("a[href], button:not([tabindex='-1'])"))];
      const i = stops.indexOf(document.activeElement as HTMLElement);
      const to = e.shiftKey ? (i <= 0 ? stops.length - 1 : i - 1) : i === stops.length - 1 || i < 0 ? 0 : -1;
      if (to >= 0) { e.preventDefault(); stops[to].focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { root.style.overflow = was; document.removeEventListener("keydown", key); };
  }, [open, close]);

  return (
    <>
      <header className="cs-top" data-away={away && !open ? "" : undefined} data-solid={solid && !open ? "" : undefined} data-open={open ? "" : undefined}
        onFocusCapture={() => setAway(false)}>
        <Link href="/" className="cs-mark" aria-label="CardioSense home"><Mark /><span>cardiosense</span></Link>
        <nav aria-label="Main" className="cs-nav">
          {NAV_LINKS.map((l) => {
            const on = under(pathname, l.href) || !!l.also?.some((h) => under(pathname, h));
            return <Link key={l.href} href={l.href} aria-current={under(pathname, l.href) ? "page" : undefined} data-on={on ? "" : undefined}>{l.name}</Link>;
          })}
        </nav>
        <div className="cs-tools">
          <div className="cs-wide"><LensSwitch size="sm" /></div>
          <div className="cs-wide"><ThemeSwitch size="sm" /></div>
          <button ref={button} type="button" className="cs-index-btn" aria-expanded={open} aria-controls="rooms" onClick={() => (open ? close() : setOpen(true))}>
            <span>{open ? "Close" : "All rooms"}</span>
            <svg viewBox="0 0 24 12" width="24" height="12" aria-hidden><path d={open ? "M3 1 L21 11 M21 1 L3 11" : "M1 8 H7 L10 2 L13 11 L15.5 8 H23"} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
      </header>

      <div id="rooms" ref={sheet} className="cs-rooms" data-open={open ? "" : undefined} hidden={!open} role="dialog" aria-modal="true" aria-label="All rooms">
        <div className="cs-rooms-in">
          <ul>
            {ROOMS.map((r, i) => (
              <li key={r.verb} style={{ ["--i" as string]: i }}>
                <p aria-hidden>{r.verb}</p>
                <ul aria-label={r.verb}>
                  {r.places.map((p) => (
                    <li key={p.href}>
                      <Link href={p.href} aria-current={pathname === p.href ? "page" : undefined} onClick={() => { if (pathname === p.href) close(); }}>
                        <b>{p.name}</b><span>{p.what}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <div className="cs-rooms-set">
            <div><p>How deep should it explain?</p><LensSwitch size="sm" /></div>
            <div><p>Light</p><ThemeSwitch size="sm" /></div>
          </div>
        </div>
      </div>
    </>
  );
}
