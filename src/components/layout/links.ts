/** The app's main places, shared by the navigation (client) and the footer (server). */
export const NAV_LINKS = [
  { href: "/read", label: "Read an ECG" },
  { href: "/lab/clinical", label: "Risk Lab" },
  { href: "/evidence", label: "Evidence" },
] as const;
