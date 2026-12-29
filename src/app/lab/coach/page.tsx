import type { Metadata } from "next";
import CoachBench from "./CoachBench";
import { workbenchOnly } from "@/lib/workbench";

export const metadata: Metadata = { title: "Camera coach workbench | CardioSense", robots: { index: false } };

export default function CoachBenchPage() {
  workbenchOnly();
  return <CoachBench />;
}
