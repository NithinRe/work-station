import { MOTION_STORAGE_KEY, readStoredMotion, resolveReduceMotion, writeStoredMotion } from './motion-storage';

function fakeStorage(initial: Record<string, string> = {}): Storage {
  const data = { ...initial };
  return {
    getItem: (key: string) => (key in data ? data[key] : null),
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  } as Storage;
}

describe('readStoredMotion', () => {
  it('falls back to system when nothing is stored', () => {
    expect(readStoredMotion(fakeStorage())).toBe('system');
  });

  it('returns a valid stored value', () => {
    expect(readStoredMotion(fakeStorage({ [MOTION_STORAGE_KEY]: 'reduce' }))).toBe('reduce');
  });

  it('ignores an unknown stored value', () => {
    expect(readStoredMotion(fakeStorage({ [MOTION_STORAGE_KEY]: 'slow' }))).toBe('system');
  });

  it('falls back to system when storage throws', () => {
    const throwing = { getItem: () => { throw new Error('blocked'); } } as unknown as Storage;
    expect(readStoredMotion(throwing)).toBe('system');
  });
});

describe('writeStoredMotion', () => {
  it('round-trips through storage', () => {
    const storage = fakeStorage();
    writeStoredMotion(storage, 'full');
    expect(readStoredMotion(storage)).toBe('full');
  });
});

describe('resolveReduceMotion', () => {
  it('follows the system only when set to system', () => {
    expect(resolveReduceMotion('system', true)).toBe(true);
    expect(resolveReduceMotion('system', false)).toBe(false);
    expect(resolveReduceMotion('reduce', false)).toBe(true);
    expect(resolveReduceMotion('full', true)).toBe(false);
  });
});
