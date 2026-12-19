/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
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
};

export default nextConfig;
