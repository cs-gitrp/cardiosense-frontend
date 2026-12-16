"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_LINKS } from "./links";


function Mark() {
  // a single heartbeat on graph paper: the product in one glyph
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden className="shrink-0">
      <rect x="0.5" y="0.5" width="25" height="25" rx="7" fill="var(--theme-accent-soft)" stroke="rgba(225,29,72,0.25)" />
      <path d="M3 15h5l2-6 3 11 2.5-8 1.5 3h6" fill="none" stroke="var(--theme-accent)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Nav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav className="glass-nav sticky top-0 z-50 w-full" aria-label="Main">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
          <Mark />
          <span className="font-display text-lg font-semibold tracking-tight text-text">CardioSense</span>
        </Link>
        <ul className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={active(l.href) ? "page" : undefined}
                className={cn(
                  "rounded-xl px-3.5 py-2 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent",
                  active(l.href) ? "bg-accent-soft text-accent" : "text-text-muted hover:bg-surface-2 hover:text-text",
                )}
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="rounded-xl p-2 text-text-muted hover:bg-surface-2 md:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
        </button>
      </div>
      <ul id="mobile-nav" hidden={!open} className="border-t border-border bg-surface px-4 py-3 md:hidden">
        {NAV_LINKS.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              aria-current={active(l.href) ? "page" : undefined}
              className={cn("block rounded-xl px-3 py-3 text-base", active(l.href) ? "bg-accent-soft font-medium text-accent" : "text-text")}
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
