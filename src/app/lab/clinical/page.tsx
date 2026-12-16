import type { Metadata } from "next";
import ClinicalLab from "./ClinicalLab";

export const metadata: Metadata = {
  title: "Clinical Risk Lab | CardioSense",
  description: "A transparent points score for coronary artery disease, and how it holds up at a hospital it never saw.",
};

export default function ClinicalLabPage() {
  return <ClinicalLab />;
}
