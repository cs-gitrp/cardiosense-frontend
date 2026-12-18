import type { Metadata } from "next";
import HomePilot from "@/components/home/HomePilot";

export const metadata: Metadata = {
  title: "CardioSense (warm theme, experiment)",
  robots: { index: false, follow: false },
};

/** A/B experiment: the same home page with a warmer, more cardiac palette. Only theme variables differ from "/". */
export default function WarmHome() {
  return <HomePilot palette="warm" />;
}
