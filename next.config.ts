import type { NextConfig } from 'next';

// Runs as a Next.js server (`next start`) so src/proxy.ts and src/app/api route handlers work.
const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Native / Node-only packages used by src/server; load them at runtime instead of bundling.
  serverExternalPackages: ['@node-rs/argon2', 'pg'],
};
export default config;
