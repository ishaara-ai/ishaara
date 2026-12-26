import type { NextConfig } from 'next';

const API_URL = process.env.API_URL ?? 'https://ishaara-ten.vercel.app';

const nextConfig: NextConfig = {
  // The browser only talks to this site, so the server doesn't need to know its address.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API_URL}/:path*` }];
  },
};

export default nextConfig;
