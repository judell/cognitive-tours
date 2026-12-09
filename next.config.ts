import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;
  // In dev, point assets at the dev server's own origin so Next's HMR
  // websocket connects there directly. A page served through a proxy that
  // can't carry websockets (e.g. Bram's app pane) otherwise retries the
  // socket and reloads itself every 40 s, and Fast Refresh never works.
  const devOrigin = `http://localhost:${process.env.PORT ?? 3000}`;
  return {
    serverExternalPackages: ['better-sqlite3'],
    assetPrefix: isDev ? devOrigin : undefined,
  };
}
