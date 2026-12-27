import type { NextConfig } from 'next';

const API_URL = process.env.API_URL ?? 'https://ishaara-ten.vercel.app';

const nextConfig: NextConfig = {
  // Live words need a WebSocket, which goes straight to the server instead of through `/api`.
  env: { LIVE_URL: `${API_URL.replace(/^http/, 'ws')}/listen` },
  // For everything else the browser only talks to this site, so the server doesn't need to know its address.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API_URL}/:path*` }];
  },
};

export default nextConfig;
