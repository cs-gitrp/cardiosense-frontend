import type { Metadata } from "next";
import Research from "./Research";

export const metadata: Metadata = {
  title: "Research desk | CardioSense",
  description: "Every idea behind CardioSense, the rule it was measured against, written before the answer, and what the numbers said.",
};

export default function ResearchPage() {
  return <Research />;
}
