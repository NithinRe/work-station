import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { E2E_BACKUP_DIR, E2E_BASE_URL, E2E_DB_PATH, E2E_PORT, E2E_TMP_DIR } from './e2e/env';

// D50: a dev-only Playwright suite that drives the real built app against a real,
// throwaway backend — never the owner's actual database. A fresh temp dir is
// created here, once per `playwright test` invocation, before any test file loads.
//
// Playwright re-imports this config file inside its worker process(es), not just
// the orchestrating CLI process — confirmed by instrumenting this file and seeing
// it execute a second time right as "Running N tests" printed. Without the guard
// below, that second import would wipe and recreate the directory the backend
// had already migrated moments earlier (started by `webServer`, which the CLI
// process launches before any worker exists), deleting its live database out
// from under it and reproducing exactly `sqlite3.OperationalError: no such table`
// on the very next request. `WT_E2E_SETUP_DONE` makes the wipe run exactly once:
// set here, inherited by any worker process forked afterwards.
if (!process.env['WT_E2E_SETUP_DONE']) {
  fs.rmSync(E2E_TMP_DIR, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(E2E_DB_PATH), { recursive: true });
  fs.mkdirSync(E2E_BACKUP_DIR, { recursive: true });
  process.env['WT_E2E_SETUP_DONE'] = '1';
}

const backendEnv: Record<string, string> = {
  ...(process.env as Record<string, string>),
  WORK_STATION_PORT: String(E2E_PORT),
  WORK_STATION_DB_PATH: E2E_DB_PATH,
  WORK_STATION_BACKUP_DIR: E2E_BACKUP_DIR,
  // Tests build into dist-e2e/, never dist/: the always-on app serves dist/, so building
  // there on a feature branch would silently swap the owner's daily app to unmerged work.
  WORK_STATION_FRONTEND_DIR: path.resolve(__dirname, 'dist-e2e', 'browser'),
};

// Hard rule: refuse to start anything if either override is somehow missing, so a
// future edit to the block above can never silently fall back to the backend's
// default (the owner's real ~/Library/Application Support/WorkStation database).
if (!backendEnv['WORK_STATION_DB_PATH'] || !backendEnv['WORK_STATION_BACKUP_DIR']) {
  throw new Error(
    'Refusing to start the e2e backend: WORK_STATION_DB_PATH and/or WORK_STATION_BACKUP_DIR ' +
      "is missing from its environment. Without both set, the backend falls back to the " +
      'real ~/Library/Application Support/WorkStation database, which the e2e suite must never touch.',
  );
}

const repoRoot = path.resolve(__dirname, '..');

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: false,
  // Every test shares one backend/database for the whole run (see env.ts) —
  // running workers serially avoids one test's writes changing counts another
  // test is mid-assertion on.
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: E2E_BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'backend/.venv/bin/python backend/wsgi.py',
    cwd: repoRoot,
    env: backendEnv,
    url: `${E2E_BASE_URL}/api/work-items`,
    reuseExistingServer: false,
    timeout: 30_000,
    stdout: 'pipe',
    stderr: 'pipe',
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
  },
  globalTeardown: './e2e/global-teardown.ts',
  projects: [
    {
      name: 'chromium-1440',
      // The full journey suite, at the owner's actual laptop viewport.
      testMatch: /journeys\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 780 } },
    },
    {
      name: 'chromium-960',
      // Narrow-window smoke check only (see e2e/responsive.smoke.spec.ts) — the
      // full journey suite already runs once per `npm run e2e` at 1440x780;
      // running all of it twice per viewport would roughly double an already-
      // serial run for marginal extra coverage.
      testMatch: /responsive\.smoke\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 960, height: 780 } },
    },
  ],
});
