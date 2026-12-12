import { defineConfig } from '@playwright/test';

// The test server's map (ADR 010): a fresh copy of the committed fixture,
// tests/fixtures/map/, in tests/.map/ (gitignored), made as the server starts.
// Run the suite from a scratch copy, never the repo: set PORT to one of its
// own (e.g. PORT=3021 npx playwright test), since the dev server holds 3000.
const port = Number(process.env.PORT || 3000);

export default defineConfig({
  testDir: './tests',
  // Records the fixture's waypoint positions; tests/keep-positions.ts restores them.
  globalSetup: './tests/snapshot-positions.ts',
  use: {
    baseURL: `http://localhost:${port}`,
  },
  webServer: {
    command: `rm -rf tests/.map && cp -R tests/fixtures/map tests/.map && next dev -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 120 * 1000,
    // The full app, whatever the local .env sets: Next doesn't read .env over
    // a variable that is already set, even to ''.
    env: {
      MAP_DIR: 'tests/.map',
      SEED_ON_EMPTY: 'false',
      NEXT_PUBLIC_MINIMAL_MAP: '',
      NEXT_PUBLIC_OPEN_ON_TOUR: '',
    },
  },
});
