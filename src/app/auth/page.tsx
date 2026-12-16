import type { Metadata } from "next";
import { PlannedScreen, TODAY } from "@/components/system/Planned";

export const metadata: Metadata = { title: "Sign in | CardioSense", robots: { index: false } };

export default function SignInPage() {
  return (
    <PlannedScreen
      title="Accounts are planned"
      what="Signing in, so you can keep your readings and come back to them, is planned for a later version. Everything works without an account today, and nothing you upload is kept."
      today={[TODAY.read, TODAY.lab, TODAY.evidence]}
    />
  );
}
