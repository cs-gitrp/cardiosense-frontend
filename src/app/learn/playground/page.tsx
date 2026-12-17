import type { Metadata } from "next";
import { Playground } from "@/components/play/Playground";

export const metadata: Metadata = {
  title: "ECG playground | Learn | CardioSense",
  description: "Drag heart rate, PR, QRS, QT, ST and axis on a modelled 12-lead ECG and watch the real PTB-XL model's calls change live, in your browser.",
};

export default function PlaygroundPage() {
  return <Playground />;
}
