import type { WorkItem } from '../models/work-item.model';
import {
  computeViewCounts,
  computeWorkTypeCounts,
  daysLate,
  groupByPriority,
  itemsForView,
  matchesSearch,
  overdueCount,
  sortByUpdatedDesc,
} from './work-item-grouping';

function makeItem(overrides: Partial<WorkItem>): WorkItem {
  return {
    work_item_id: 'id-1',
    title: 'Sample item',
    work_type: 'Research',
    requester: 'Someone',
    current_understanding: 'Understanding it',
    status: 'Active',
    priority: 2,
    next_action: 'Do the thing',
    due_date: '2026-10-01',
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-09-01T00:00:00Z',
    is_overdue: false,
    ...overrides,
  };
}

describe('groupByPriority', () => {
  it('buckets items by priority in 1, 2, 3 order and omits empty buckets', () => {
    const items = [
      makeItem({ work_item_id: 'low', priority: 3 }),
      makeItem({ work_item_id: 'high', priority: 1 }),
    ];
    const groups = groupByPriority(items);
    expect(groups.map((g) => g.priority)).toEqual([1, 3]);
  });

  it('sorts non-Paused items by due date ascending within a priority group', () => {
    const items = [
      makeItem({ work_item_id: 'later', priority: 1, due_date: '2026-12-01' }),
      makeItem({ work_item_id: 'sooner', priority: 1, due_date: '2026-10-01' }),
    ];
    const [group] = groupByPriority(items);
    expect(group.items.map((i) => i.work_item_id)).toEqual(['sooner', 'later']);
  });

  it('puts Paused items after non-Paused items within the same priority group (D44)', () => {
    const items = [
      makeItem({ work_item_id: 'paused', priority: 1, status: 'Paused', due_date: '2026-09-01' }),
      makeItem({ work_item_id: 'active', priority: 1, status: 'Active', due_date: '2026-12-01' }),
    ];
    const [group] = groupByPriority(items);
    expect(group.items.map((i) => i.work_item_id)).toEqual(['active', 'paused']);
  });
});

describe('sortByUpdatedDesc', () => {
  it('orders newest updated_at first (Done/Cancelled sort rule)', () => {
    const items = [
      makeItem({ work_item_id: 'old', updated_at: '2026-01-01T00:00:00Z' }),
      makeItem({ work_item_id: 'new', updated_at: '2026-06-01T00:00:00Z' }),
    ];
    expect(sortByUpdatedDesc(items).map((i) => i.work_item_id)).toEqual(['new', 'old']);
  });
});

describe('daysLate', () => {
  // Built with the local Date(y, m, d) constructor (month is 0-indexed), not an ISO
  // string, so the test's notion of "today" can't shift by a day under a different
  // test-runner timezone the way `new Date('...T00:00:00Z')` could.
  it('returns 0 for a due date of today', () => {
    expect(daysLate('2026-09-25', new Date(2026, 8, 25))).toBe(0);
  });

  it('returns the whole number of days since the due date', () => {
    expect(daysLate('2026-09-20', new Date(2026, 8, 25))).toBe(5);
  });

  it('never returns a negative number for a future due date', () => {
    expect(daysLate('2026-10-01', new Date(2026, 8, 25))).toBe(0);
  });
});

describe('matchesSearch', () => {
  const item = makeItem({
    title: 'Tariff review: Northgate campus',
    requester: 'Facilities manager',
    current_understanding: 'Moved to a time-of-use tariff in June',
    next_action: 'Pull last 12 months of bills',
  });

  it('matches on title, requester, current context and next action, case-insensitively', () => {
    expect(matchesSearch(item, 'northgate')).toBe(true);
    expect(matchesSearch(item, 'FACILITIES')).toBe(true);
    expect(matchesSearch(item, 'time-of-use')).toBe(true);
    expect(matchesSearch(item, '12 months')).toBe(true);
  });

  it('returns false when nothing matches', () => {
    expect(matchesSearch(item, 'vendor go-live')).toBe(false);
  });

  it('treats a blank query as matching everything', () => {
    expect(matchesSearch(item, '   ')).toBe(true);
  });

  it('does not crash on a Done item with a null next_action', () => {
    const done = makeItem({ status: 'Done', next_action: null });
    expect(matchesSearch(done, 'sample')).toBe(true);
  });
});

describe('itemsForView', () => {
  const open = makeItem({ work_item_id: 'active', status: 'Active' });
  const waiting = makeItem({ work_item_id: 'waiting', status: 'Waiting' });
  const paused = makeItem({ work_item_id: 'paused', status: 'Paused' });
  const done = makeItem({ work_item_id: 'done', status: 'Done', next_action: null });
  const cancelled = makeItem({ work_item_id: 'cancelled', status: 'Cancelled', next_action: null });
  const overdue = makeItem({ work_item_id: 'overdue', status: 'Active', is_overdue: true });
  const all = [open, waiting, paused, done, cancelled, overdue];

  it('open view includes Active, Waiting and Paused only', () => {
    const ids = itemsForView(all, 'open').map((i) => i.work_item_id);
    expect(ids).toEqual(['active', 'waiting', 'paused', 'overdue']);
  });

  it('overdue view is driven by the is_overdue flag, not recomputed locally', () => {
    expect(itemsForView(all, 'overdue').map((i) => i.work_item_id)).toEqual(['overdue']);
  });

  it('done and cancelled views are mutually exclusive from open', () => {
    expect(itemsForView(all, 'done').map((i) => i.work_item_id)).toEqual(['done']);
    expect(itemsForView(all, 'cancelled').map((i) => i.work_item_id)).toEqual(['cancelled']);
  });
});

describe('computeViewCounts / computeWorkTypeCounts / overdueCount', () => {
  it('counts each view independently', () => {
    const items = [
      makeItem({ work_item_id: '1', status: 'Active' }),
      makeItem({ work_item_id: '2', status: 'Waiting' }),
      makeItem({ work_item_id: '3', status: 'Paused' }),
    ];
    const counts = computeViewCounts(items);
    expect(counts.open).toBe(3);
    expect(counts.waiting).toBe(1);
    expect(counts.paused).toBe(1);
    expect(counts.done).toBe(0);
  });

  it('counts items per work type', () => {
    const items = [
      makeItem({ work_item_id: '1', work_type: 'Research' }),
      makeItem({ work_item_id: '2', work_type: 'Research' }),
      makeItem({ work_item_id: '3', work_type: 'Support' }),
    ];
    const counts = computeWorkTypeCounts(items, ['Research', 'Support', 'Project']);
    expect(counts['Research']).toBe(2);
    expect(counts['Support']).toBe(1);
    expect(counts['Project']).toBe(0);
  });

  it('overdueCount only counts is_overdue items', () => {
    const items = [makeItem({ is_overdue: true }), makeItem({ is_overdue: false })];
    expect(overdueCount(items)).toBe(1);
  });
});
