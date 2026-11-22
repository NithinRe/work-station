import { FACTS_PANEL_STORAGE_KEY, readStoredCollapsed, SIDEBAR_STORAGE_KEY, writeStoredCollapsed } from './collapse-storage';

function fakeStorage(initial: Record<string, string> = {}): Storage {
  const data = { ...initial };
  return {
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  } as Storage;
}

const throwingStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
} as unknown as Storage;

describe('collapse storage', () => {
  it('defaults to expanded when nothing, or something unknown, is stored', () => {
    expect(readStoredCollapsed(fakeStorage(), SIDEBAR_STORAGE_KEY)).toBe(false);
    expect(readStoredCollapsed(fakeStorage({ [SIDEBAR_STORAGE_KEY]: 'sideways' }), SIDEBAR_STORAGE_KEY)).toBe(false);
    expect(readStoredCollapsed(undefined, SIDEBAR_STORAGE_KEY)).toBe(false);
  });

  it('round-trips the collapsed choice', () => {
    const storage = fakeStorage();
    writeStoredCollapsed(storage, SIDEBAR_STORAGE_KEY, true);
    expect(readStoredCollapsed(storage, SIDEBAR_STORAGE_KEY)).toBe(true);
    writeStoredCollapsed(storage, SIDEBAR_STORAGE_KEY, false);
    expect(readStoredCollapsed(storage, SIDEBAR_STORAGE_KEY)).toBe(false);
  });

  it('never throws when storage is blocked', () => {
    expect(readStoredCollapsed(throwingStorage, SIDEBAR_STORAGE_KEY)).toBe(false);
    expect(() => writeStoredCollapsed(throwingStorage, SIDEBAR_STORAGE_KEY, true)).not.toThrow();
  });

  it('keeps the sidebar and the facts panel independent', () => {
    const storage = fakeStorage();
    writeStoredCollapsed(storage, FACTS_PANEL_STORAGE_KEY, true);
    expect(readStoredCollapsed(storage, FACTS_PANEL_STORAGE_KEY)).toBe(true);
    expect(readStoredCollapsed(storage, SIDEBAR_STORAGE_KEY)).toBe(false);
  });
});
