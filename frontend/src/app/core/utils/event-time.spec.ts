import { localDateTimeToUtcIso, utcIsoToLocalParts } from './event-time';

describe('localDateTimeToUtcIso', () => {
  it('converts a local date and time to a UTC ISO string ending in Z', () => {
    const iso = localDateTimeToUtcIso('2026-09-25', '14:30');
    expect(iso).not.toBeNull();
    expect(iso!.endsWith('Z')).toBe(true);
    // Round-trip through Date to check it represents the intended local instant,
    // independent of the test runner's own timezone.
    const expected = new Date(2026, 8, 25, 14, 30, 0, 0).toISOString();
    expect(iso).toBe(expected);
  });

  it('defaults to midnight when no time is given', () => {
    const iso = localDateTimeToUtcIso('2026-09-25', '');
    expect(iso).toBe(new Date(2026, 8, 25, 0, 0, 0, 0).toISOString());
  });

  it('returns null for a blank date', () => {
    expect(localDateTimeToUtcIso('', '14:30')).toBeNull();
  });

  it('returns null for a malformed date', () => {
    expect(localDateTimeToUtcIso('25/09/2026', '14:30')).toBeNull();
  });

  it('returns null for an impossible calendar date instead of silently rolling it over', () => {
    // JS's Date would otherwise turn Feb 30 into Mar 2 without complaint.
    expect(localDateTimeToUtcIso('2026-02-30', '09:00')).toBeNull();
  });

  it('returns null for a malformed time', () => {
    expect(localDateTimeToUtcIso('2026-09-25', '2:3pm')).toBeNull();
  });
});

describe('utcIsoToLocalParts', () => {
  it('round-trips with localDateTimeToUtcIso', () => {
    const iso = localDateTimeToUtcIso('2026-09-25', '14:30')!;
    expect(utcIsoToLocalParts(iso)).toEqual({ date: '2026-09-25', time: '14:30' });
  });

  it('pads single-digit hours and minutes', () => {
    const iso = new Date(2026, 0, 5, 4, 5, 0, 0).toISOString();
    expect(utcIsoToLocalParts(iso)).toEqual({ date: '2026-01-05', time: '04:05' });
  });
});
