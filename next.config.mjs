/** @param {string} phase @returns {import('next').NextConfig} */
const nextConfig = (phase) => ({
  // page.dev.tsx is a workbench: a page for building and checking a component. The dev server opens them; a production
  // build leaves them out (their addresses don't exist there) unless it is made with CS_WORKBENCH=1
  pageExtensions: phase === "phase-development-server" || process.env.CS_WORKBENCH === "1" ? ["dev.tsx", "tsx", "ts"] : ["tsx", "ts"],
  // a second copy can run beside a built one without touching its files: CS_DIST=.next-check npm run dev
  distDir: process.env.CS_DIST || ".next",
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  // Next starts page-generation workers per CPU (24 node processes at once on this 12-thread PC, measured 24 Dec), each
  // loading the whole app, while other sessions share the machine. A few workers build the 177 pages about as fast.
  // CS_BUILD_CPUS overrides it (CI has its own machine).
  experimental: {
    cpus: Number(process.env.CS_BUILD_CPUS) || 3,
  },
  // pages of the old site that moved: old links and bookmarks still land somewhere useful
  async redirects() {
    return [
      { source: "/assess", destination: "/read", permanent: false },
      { source: "/warm", destination: "/", permanent: false },
      { source: "/insights", destination: "/evidence", permanent: false },
      // saved readings, profiles and the overview now live in My heart (kept on the device)
      { source: "/history", destination: "/my-heart", permanent: false },
      { source: "/profile", destination: "/my-heart", permanent: false },
      { source: "/dashboard", destination: "/my-heart", permanent: false },
    ];
  },
});

export default nextConfig;
