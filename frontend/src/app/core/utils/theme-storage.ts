// D38: appearance is saved in localStorage only, wrapped in try/catch — a private
// window, blocked storage or a corrupted value must never crash the app; it falls
// back to 'system'.
export type AppearanceSetting = 'light' | 'dark' | 'system';

export const THEME_STORAGE_KEY = 'work-station.appearance';

const VALID: readonly AppearanceSetting[] = ['light', 'dark', 'system'];

export function readStoredAppearance(storage: Storage | undefined): AppearanceSetting {
  try {
    const raw = storage?.getItem(THEME_STORAGE_KEY);
    if (raw && (VALID as readonly string[]).includes(raw)) {
      return raw as AppearanceSetting;
    }
  } catch {
    // Storage unavailable (private browsing, disabled cookies, ...) — fall back below.
  }
  return 'system';
}

export function writeStoredAppearance(storage: Storage | undefined, value: AppearanceSetting): void {
  try {
    storage?.setItem(THEME_STORAGE_KEY, value);
  } catch {
    // Best effort only; the app keeps working with the in-memory setting.
  }
}

/** Resolves the setting to an actual light/dark, given whether the OS prefers dark. */
export function resolveIsDark(setting: AppearanceSetting, systemPrefersDark: boolean): boolean {
  if (setting === 'dark') return true;
  if (setting === 'light') return false;
  return systemPrefersDark;
}
