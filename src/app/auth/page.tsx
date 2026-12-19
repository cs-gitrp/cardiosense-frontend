import type { Metadata } from "next";
import { PlannedScreen, TODAY } from "@/components/system/Planned";

export const metadata: Metadata = { title: "Sign in | CardioSense", robots: { index: false } };

export default function SignInPage() {
  return (
    <PlannedScreen
      title="No account needed."
      what="Everything works without one. Readings you choose to keep stay on this device, in My heart. Signing in, so they can follow you to another device, is planned."
      today={[TODAY.read, TODAY.keep, TODAY.evidence]}
    />
  );
}
