import type { Metadata } from "next";
import { AtlasIndex } from "@/components/learn/AtlasIndex";

export const metadata: Metadata = {
  title: "Learn: the heart atlas | CardioSense",
  description: "All 71 ECG findings in plain words, with real cardiologist-labelled ECGs, how common each is and how well the models read it.",
};

export default function LearnPage() {
  return <AtlasIndex />;
}
