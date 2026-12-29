import type { Metadata } from "next";
import HomePilot from "@/components/home/HomePilot";
import { workbenchOnly } from "@/lib/workbench";

export const metadata: Metadata = { title: "CardioSense (first palette, kept for comparison)", robots: { index: false, follow: false } };

/** The home page in its first, cooler palette. The site wears the warm one (Chandan, 18 Dec 2026). */
export default function CleanHome() {
  workbenchOnly();
  return <HomePilot palette="base" />;
}
