import type { Metadata } from "next";
import "./globals.css";
import Nav from "@/components/layout/Nav";
import Footer from "@/components/layout/Footer";

export const metadata: Metadata = {
  title: "CardioSense: the ECG reader that knows when it can't tell",
  description:
    "Upload an ECG and see what the models read, each finding called likely, unlikely, or can't tell. A research demonstration, not a medical device.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col justify-between">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-xl focus:bg-text focus:px-4 focus:py-2 focus:text-white">
          Skip to content
        </a>
        <div className="flex-grow">
          <Nav />
          <main id="main" className="relative z-10 mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
            {children}
          </main>
        </div>
        <Footer />
      </body>
    </html>
  );
}
