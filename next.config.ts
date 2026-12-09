import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ['better-sqlite3'],
  experimental: {
    // Off so the app hydrates where the dev HMR websocket can't connect,
    // e.g. Bram's app pane (bramapp://). On, React's debug info for the
    // first render arrives over that socket and hydration waits for it.
    reactDebugChannel: false,
  },
};

export default nextConfig;
