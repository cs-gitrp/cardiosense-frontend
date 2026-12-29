import { redirect } from "next/navigation";

/** The old site's sign-in address: signing in now lives with sync, the one thing it is for. */
export default function SignInPage() {
  redirect("/my-heart/sync");
}
