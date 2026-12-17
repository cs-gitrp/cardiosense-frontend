import type { Metadata } from "next";
import { PlannedScreen, TODAY } from "@/components/system/Planned";

export const metadata: Metadata = { title: "Learn | CardioSense" };

export default function LearnPage() {
  return (
    <PlannedScreen
      title="The heart atlas is being built"
      what="A page for each of the 71 findings: a real ECG you can scrub through, the heart's beat timed to it, how common it is and how well our models read it, plus a playground where you shape an ECG with sliders and watch the model read it live."
      today={[TODAY.read, TODAY.evidence]}
    />
  );
}
