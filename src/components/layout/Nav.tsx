"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Mark } from "@/components/brand/Mark";
import { LangSwitch, LensSwitch, ThemeSwitch } from "@/components/prefs/Switches";
import { Popover } from "@/components/ui/Popover";
import { useT } from "@/lib/i18n/useT";
import { NAV_LINKS } from "./links";

/** The room you are in is underlined by a single heartbeat of the pulse line. */
function RoomBeat() {
  return (
    <svg viewBox="0 0 60 8" preserveAspectRatio="none" className="pointer-events-none absolute -bottom-[7px] left-2 right-2 h-[8px] w-[calc(100%-16px)]" aria-hidden>
      <path d="M0 6h22l2-3 2 3h2l2-6 2.5 8 1.5-4h3l2-2 2 2h17" fill="none" stroke="var(--heart)" strokeWidth="1.5"
        strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" pathLength={100}
        style={{ strokeDasharray: 100, animation: "draw-in 0.7s var(--ease-out) both", ["--len" as string]: 100 }} />
    </svg>
  );
}

function Display() {
  const t = useT();
  return (
    <Popover
      label={`${t("theme.label")} · ${t("lang.label")}`}
      trigger={({ props, open }) => (
        <button type="button" {...props} className={cn("btn-ghost h-9 w-9 !p-0", open && "bg-surface-2 text-ink")} aria-label={`${t("theme.label")} · ${t("lang.label")}`}>
          <SlidersHorizontal size={16} aria-hidden />
        </button>
      )}
    >
      <div className="space-y-3">
        <div>
          <p className="label-mono mb-1.5">{t("theme.label")}</p>
          <ThemeSwitch />
        </div>
        <div>
          <p className="label-mono mb-1.5">{t("lang.label")}</p>
          <LangSwitch />
        </div>
      </div>
    </Popover>
  );
}

export default function Nav() {
  const pathname = usePathname();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header
      className={cn("sticky top-0 z-50 w-full border-b transition-[background-color,border-color,box-shadow] duration-300",
        scrolled ? "border-line bg-[color-mix(in_srgb,var(--bg)_86%,transparent)] backdrop-blur-md" : "border-transparent bg-bg")}
    >
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5 rounded-lg pr-1">
          <Mark live />
          <span className="font-display text-[17px] font-semibold tracking-tight text-ink">CardioSense</span>
        </Link>

        <ul className="ml-4 hidden items-center gap-0.5 lg:flex">
          {NAV_LINKS.map((l) => (
            <li key={l.href} className="relative">
              <Link
                href={l.href}
                aria-current={active(l.href) ? "page" : undefined}
                className={cn("relative block rounded-[9px] px-3 py-2 text-[14px] font-medium transition-colors",
                  active(l.href) ? "text-ink" : "text-ink-3 hover:bg-surface-2 hover:text-ink")}
              >
                {t(l.key)}
                {active(l.href) && <RoomBeat key={pathname} />}
              </Link>
            </li>
          ))}
        </ul>

        <div className="ml-auto hidden items-center gap-2 md:flex">
          <LensSwitch />
          <Display />
        </div>

        <button
          type="button"
          className="btn-ghost ml-auto h-10 w-10 !p-0 lg:hidden md:ml-0"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? t("shell.menuClose") : t("shell.menuOpen")}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
        </button>
      </nav>

      <div id="mobile-nav" hidden={!open} className="border-t border-line bg-surface px-4 pb-5 pt-3 lg:hidden">
        <ul className="space-y-0.5">
          {NAV_LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} aria-current={active(l.href) ? "page" : undefined}
                className={cn("flex items-center justify-between rounded-[10px] px-3 py-3 text-[16px]",
                  active(l.href) ? "bg-heart-soft font-medium text-ink" : "text-ink-2")}>
                {t(l.key)}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-4 space-y-3 border-t border-line pt-4 md:hidden">
          <div><p className="label-mono mb-1.5">{t("lens.label")}</p><LensSwitch /></div>
          <div className="flex flex-wrap gap-4">
            <div><p className="label-mono mb-1.5">{t("theme.label")}</p><ThemeSwitch /></div>
            <div><p className="label-mono mb-1.5">{t("lang.label")}</p><LangSwitch /></div>
          </div>
        </div>
      </div>
    </header>
  );
}
