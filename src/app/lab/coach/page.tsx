import type { Metadata } from "next";
import CoachBench from "./CoachBench";

export const metadata: Metadata = { title: "Camera coach workbench | CardioSense", robots: { index: false } };

export default function CoachBenchPage() {
  return <CoachBench />;
}
