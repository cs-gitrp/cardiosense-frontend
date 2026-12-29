import { notFound } from "next/navigation";

/** Pages for building and checking a component. They open on a developer's machine, and in a production build only when
 *  it is made with NEXT_PUBLIC_WORKBENCH=1; anywhere else the address doesn't exist. */
export function workbenchOnly() {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_WORKBENCH !== "1") notFound();
}
