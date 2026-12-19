"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Unplugged } from "@/components/system/Unplugged";

export default function NotFound() {
  const router = useRouter();
  return (
    <div>
      <div className="sys">
        <h1 className="display-xl">This lead isn&rsquo;t connected.</h1>
        <p className="lede">There&rsquo;s no page at this address. The link may be from the old version of the site, or mistyped.</p>
        <div className="sys-acts">
          <Link href="/" className="btn-primary">Go home</Link>
          <Link href="/read" className="btn-secondary">Read a recording</Link>
        </div>
      </div>
      <Unplugged onPlug={() => router.push("/")} hint="Or plug it back in" />
    </div>
  );
}
