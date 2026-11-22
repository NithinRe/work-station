import { readStoredAppearance, resolveIsDark, writeStoredAppearance, THEME_STORAGE_KEY } from './theme-storage';

function fakeStorage(initial: Record<string, string> = {}): Storage {
  const data = { ...initial };
  return {
    getItem: (key: string) => (key in data ? data[key] : null),
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
    removeItem: (key: string) => {
      delete data[key];
    },
    clear: () => {
      for (const key of Object.keys(data)) delete data[key];
    },
    key: (i: number) => Object.keys(data)[i] ?? null,
    get length() {
      return Object.keys(data).length;
    },
  } as Storage;
}

describe('readStoredAppearance', () => {
  it('falls back to system when nothing is stored', () => {
    expect(readStoredAppearance(fakeStorage())).toBe('system');
  });

  it('returns a valid stored value', () => {
    expect(readStoredAppearance(fakeStorage({ [THEME_STORAGE_KEY]: 'dark' }))).toBe('dark');
  });

  it('falls back to system for a corrupted/unknown stored value', () => {
    expect(readStoredAppearance(fakeStorage({ [THEME_STORAGE_KEY]: 'purple' }))).toBe('system');
  });

  it('falls back to system when storage is unavailable (undefined)', () => {
    expect(readStoredAppearance(undefined)).toBe('system');
  });

  it('falls back to system when storage.getItem throws (private browsing)', () => {
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError');
      },
    } as unknown as Storage;
    expect(readStoredAppearance(throwing)).toBe('system');
  });
});

describe('writeStoredAppearance', () => {
  it('writes the value so a later read returns it', () => {
    const storage = fakeStorage();
    writeStoredAppearance(storage, 'light');
    expect(readStoredAppearance(storage)).toBe('light');
  });

  it('does not throw when storage.setItem throws (quota exceeded, private mode)', () => {
    const throwing = {
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    } as unknown as Storage;
    expect(() => writeStoredAppearance(throwing, 'dark')).not.toThrow();
  });
});

describe('resolveIsDark', () => {
  it('resolves light and dark settings directly, ignoring the system preference', () => {
    expect(resolveIsDark('light', true)).toBe(false);
    expect(resolveIsDark('dark', false)).toBe(true);
  });

  it('resolves system by following the OS preference', () => {
    expect(resolveIsDark('system', true)).toBe(true);
    expect(resolveIsDark('system', false)).toBe(false);
  });
});
