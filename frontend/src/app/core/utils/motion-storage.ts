// D68: the Motion setting is saved in localStorage only, like Appearance (D38), and
// for the same reason wrapped in try/catch: blocked storage or a corrupted value
// falls back to 'system' instead of crashing the app.
export type MotionSetting = 'full' | 'reduce' | 'system';

export const MOTION_STORAGE_KEY = 'work-station.motion';

const VALID: readonly MotionSetting[] = ['full', 'reduce', 'system'];

export function readStoredMotion(storage: Storage | undefined): MotionSetting {
  try {
    const raw = storage?.getItem(MOTION_STORAGE_KEY);
    if (raw && (VALID as readonly string[]).includes(raw)) {
      return raw as MotionSetting;
    }
  } catch {
    // Storage unavailable (private browsing, disabled cookies, ...) — fall back below.
  }
  return 'system';
}

export function writeStoredMotion(storage: Storage | undefined, value: MotionSetting): void {
  try {
    storage?.setItem(MOTION_STORAGE_KEY, value);
  } catch {
    // Best effort only; the app keeps working with the in-memory setting.
  }
}

/** Resolves the setting to "reduce motion or not", given the macOS Reduce motion setting. */
export function resolveReduceMotion(setting: MotionSetting, systemPrefersReduced: boolean): boolean {
  if (setting === 'reduce') return true;
  if (setting === 'full') return false;
  return systemPrefersReduced;
}
