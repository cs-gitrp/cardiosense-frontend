import type { Metadata } from "next";
import Research from "./Research";

export const metadata: Metadata = {
  title: "Open research desk | CardioSense",
  description: "Every CardioSense experiment with the rule written before its results, and what happened, including what didn't work.",
};

export default function ResearchPage() {
  return <Research />;
}
