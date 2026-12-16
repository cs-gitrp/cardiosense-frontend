import type { Metadata } from "next";
import Evidence from "./Evidence";

export const metadata: Metadata = {
  title: "Evidence | CardioSense",
  description: "How each model behind the CardioSense ECG reader scored on held-out test ECGs, statement by statement.",
};

export default function EvidencePage() {
  return <Evidence />;
}
