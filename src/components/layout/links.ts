import type { Key } from "@/lib/i18n";

/** The rooms, shared by the header (client) and the footer (server). */
export const NAV_LINKS: readonly { href: string; key: Key }[] = [
  { href: "/read", key: "nav.read" },
  { href: "/guide", key: "nav.guide" },
  { href: "/learn", key: "nav.learn" },
  { href: "/my-heart", key: "nav.myHeart" },
  { href: "/lab/clinical", key: "nav.riskLab" },
  { href: "/evidence", key: "nav.evidence" },
];
