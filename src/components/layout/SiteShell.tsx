"use client";
import { usePathname } from "next/navigation";

/** Every page gets the site's nav, main column and footer, except the home page, which is a full-bleed
 *  experience with its own header and footer (and so is its warm-theme experiment at /warm). */
export default function SiteShell({ nav, footer, children }: { nav: React.ReactNode; footer: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname();
  if (path === "/" || path === "/warm") return <>{children}</>;   // the home page and its warm-theme experiment
  return (
    <>
      {nav}
      <main id="main" className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        {children}
      </main>
      {footer}
    </>
  );
}
