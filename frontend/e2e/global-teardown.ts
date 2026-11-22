import fs from 'node:fs';
import { E2E_TMP_DIR } from './env';

// Removes the throwaway database/backups directory after the run. The directory
// only ever lives under the OS temp dir (see env.ts) — this never touches
// ~/Library/Application Support/WorkStation.
export default async function globalTeardown(): Promise<void> {
  fs.rmSync(E2E_TMP_DIR, { recursive: true, force: true });
}
