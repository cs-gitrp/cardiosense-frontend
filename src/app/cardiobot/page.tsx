import type { Metadata } from "next";
import { PlannedScreen, TODAY } from "@/components/system/Planned";

export const metadata: Metadata = { title: "Ask about a reading | CardioSense", robots: { index: false } };

export default function AssistantPage() {
  return (
    <PlannedScreen
      title="An assistant that explains a reading is planned"
      what="Asking questions about a reading in plain words, answered only from that reading and its evidence, is planned for a later version. Today each reading explains its own calls, measurements and cautions."
      today={[TODAY.read, TODAY.evidence]}
    />
  );
}
