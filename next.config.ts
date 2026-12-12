import type { NextConfig } from "next";

// The presentation build (pages-presentation): a static, view-only export for
// GitHub Pages, served under the repo's name. Keep the path in step with
// PRESENTATION_BASE_PATH in app/lib/project.ts.
const PRESENTATION = process.env.NEXT_PUBLIC_PRESENTATION?.trim() === 'true';
const PRESENTATION_BASE_PATH = '/cognitive-tours';

const nextConfig: NextConfig = {
  serverExternalPackages: ['better-sqlite3'],
  // No "N" dev-tools badge: it sits bottom-left on top of the map's corner
  // controls (zoom, fit view, link label size) and swallows their clicks.
  devIndicators: false,
  experimental: {
    // Off so the app hydrates where the dev HMR websocket can't connect,
    // e.g. Bram's app pane (bramapp://). On, React's debug info for the
    // first render arrives over that socket and hydration waits for it.
    reactDebugChannel: false,
  },
  ...(PRESENTATION
    ? {
        output: 'export' as const,
        basePath: PRESENTATION_BASE_PATH,
        assetPrefix: PRESENTATION_BASE_PATH,
        trailingSlash: true,
        images: { unoptimized: true },
        // Only *.presentation.tsx files are layouts and pages here: the index
        // (app/page.presentation.tsx), one page per presentation
        // (app/[name]/page.presentation.tsx) and their layout. The normal app
        // (app/page.tsx) and every API route (route.ts, which a static export
        // can't serve) drop out; with the default extensions the normal build
        // ignores the *.presentation.tsx files (their basename isn't "page").
        pageExtensions: ['presentation.tsx'],
      }
    : {}),
};

export default nextConfig;
