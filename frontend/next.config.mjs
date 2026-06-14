/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // Same-origin proxy to the backend — lets the app run with
  // NEXT_PUBLIC_API_URL pointing at the frontend origin (avoids CORS when the
  // dev server runs on a port the backend doesn't allowlist). Dormant when the
  // browser talks to the backend directly.
  async rewrites() {
    const backend = process.env.BACKEND_INTERNAL_URL || 'http://localhost:8000';
    return [{ source: '/api/:path*', destination: `${backend}/api/:path*` }];
  },
};

export default nextConfig;
