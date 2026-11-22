// Whether the owner collapsed a panel: the sidebar to its icon rail (D61), the
// item page's facts panel to its slim rail (D68) or the sidebar's work-type list
// (D69). Saved in localStorage only,
// wrapped in try/catch like the appearance setting (D38): blocked storage or an
// unknown value must never crash the app; it falls back to expanded.
export const SIDEBAR_STORAGE_KEY = 'work-station.sidebar';
export const FACTS_PANEL_STORAGE_KEY = 'work-station.facts-panel';
export const WORK_TYPES_STORAGE_KEY = 'work-station.work-types';

export function readStoredCollapsed(storage: Storage | undefined, key: string): boolean {
  try {
    return storage?.getItem(key) === 'collapsed';
  } catch {
    return false;
  }
}

export function writeStoredCollapsed(storage: Storage | undefined, key: string, collapsed: boolean): void {
  try {
    storage?.setItem(key, collapsed ? 'collapsed' : 'expanded');
  } catch {
    // Best effort only; the panel keeps working with the in-memory state.
  }
}

/** window.localStorage, or undefined where reading it throws (storage blocked by the browser). */
export function safeStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}
