// Shared constants for the throwaway backend the e2e suite drives. Everything here
// lives under the OS temp directory — never under the real
// `~/Library/Application Support/WorkStation` data folder the owner uses daily.
// playwright.config.ts recreates this directory fresh before every run; the e2e
// tests never seed or rely on data left over from a previous run.
import os from 'node:os';
import path from 'node:path';

export const E2E_PORT = 5099;
export const E2E_TMP_DIR = path.join(os.tmpdir(), 'work-station-e2e');
export const E2E_DB_PATH = path.join(E2E_TMP_DIR, 'data', 'work_station.db');
export const E2E_BACKUP_DIR = path.join(E2E_TMP_DIR, 'backups');
export const E2E_BASE_URL = `http://127.0.0.1:${E2E_PORT}`;
