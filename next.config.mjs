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
      { source: "/insights", destination: "/evidence", permanent: false },
    ];
  },
};

export default nextConfig;
