import { reasonRequiredFor, showStatusRow, validUpdateEventTypes } from './update-event-types';

describe('validUpdateEventTypes', () => {
  it('offers Pause (not Resume) for an Active item', () => {
    const types = validUpdateEventTypes('Active');
    expect(types).toContain('Pause');
    expect(types).not.toContain('Resume');
  });

  it('offers Pause (not Resume) for a Waiting item', () => {
    const types = validUpdateEventTypes('Waiting');
    expect(types).toContain('Pause');
    expect(types).not.toContain('Resume');
  });

  it('offers Resume (not Pause) for a Paused item', () => {
    const types = validUpdateEventTypes('Paused');
    expect(types).toContain('Resume');
    expect(types).not.toContain('Pause');
  });

  it('always offers Discovery, Update and Decision for open statuses', () => {
    for (const status of ['Active', 'Waiting', 'Paused'] as const) {
      const types = validUpdateEventTypes(status);
      expect(types).toEqual(expect.arrayContaining(['Discovery', 'Update', 'Decision']));
    }
  });
});

describe('reasonRequiredFor', () => {
  it('requires a reason for Pause and Resume only (D30)', () => {
    expect(reasonRequiredFor('Pause')).toBe(true);
    expect(reasonRequiredFor('Resume')).toBe(true);
    expect(reasonRequiredFor('Discovery')).toBe(false);
    expect(reasonRequiredFor('Update')).toBe(false);
    expect(reasonRequiredFor('Decision')).toBe(false);
  });
});

describe('showStatusRow', () => {
  it('hides the Active/Waiting + due date row for Pause and Resume (D45)', () => {
    expect(showStatusRow('Pause')).toBe(false);
    expect(showStatusRow('Resume')).toBe(false);
  });

  it('shows the row for Discovery, Update and Decision', () => {
    expect(showStatusRow('Discovery')).toBe(true);
    expect(showStatusRow('Update')).toBe(true);
    expect(showStatusRow('Decision')).toBe(true);
  });
});
