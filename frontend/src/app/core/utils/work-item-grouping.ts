// Pure functions the UI uses to mirror the API's business rules client-side (D43: the
// app filters/counts/groups on the client from one GET /api/work-items call). Kept
// framework-free so they're trivial to unit test.
import type { Priority, WorkItem, WorkItemStatus, WorkType } from '../models/work-item.model';
import type { ViewKey } from '../models/view.model';

export interface PriorityGroup {
  priority: Priority;
  items: WorkItem[];
}

/** Open-view items (Active/Waiting/Paused) bucketed 1/2/3, Paused sorted after
 *  non-Paused within each bucket, and by due date ascending within that split (D13, D44).
 *  Empty priority buckets are omitted. */
export function groupByPriority(items: WorkItem[]): PriorityGroup[] {
  const buckets = new Map<Priority, WorkItem[]>([
    [1, []],
    [2, []],
    [3, []],
  ]);
  for (const item of items) {
    buckets.get(item.priority)?.push(item);
  }
  const groups: PriorityGroup[] = [];
  for (const priority of [1, 2, 3] as Priority[]) {
    const bucket = buckets.get(priority) ?? [];
    if (bucket.length === 0) continue;
    const sorted = [...bucket].sort((a, b) => {
      const aPaused = a.status === 'Paused';
      const bPaused = b.status === 'Paused';
      if (aPaused !== bPaused) return aPaused ? 1 : -1;
      return a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : 0;
    });
    groups.push({ priority, items: sorted });
  }
  return groups;
}

/** Done/Cancelled views: newest-closed first (docs/api-contract.md sort rule). */
export function sortByUpdatedDesc(items: WorkItem[]): WorkItem[] {
  return [...items].sort((a, b) => (a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : 0));
}

/** Whole days an item is late. Only meaningful when the item is_overdue; Paused items
 *  are never overdue (D44), enforced by the server's is_overdue flag already. */
export function daysLate(dueDate: string, today: Date): number {
  const due = new Date(`${dueDate}T00:00:00Z`);
  const todayUtc = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.max(0, Math.round((todayUtc.getTime() - due.getTime()) / msPerDay));
}

/** D21/D43: search over title, requester, current context and next action. */
export function matchesSearch(item: WorkItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    item.title.toLowerCase().includes(q) ||
    item.requester.toLowerCase().includes(q) ||
    item.current_understanding.toLowerCase().includes(q) ||
    (item.next_action ?? '').toLowerCase().includes(q)
  );
}

export function itemsForView(items: WorkItem[], view: ViewKey): WorkItem[] {
  switch (view) {
    case 'open':
      return items.filter((i) => i.status === 'Active' || i.status === 'Waiting' || i.status === 'Paused');
    case 'overdue':
      return items.filter((i) => i.is_overdue);
    case 'waiting':
      return items.filter((i) => i.status === 'Waiting');
    case 'paused':
      return items.filter((i) => i.status === 'Paused');
    case 'done':
      return items.filter((i) => i.status === 'Done');
    case 'cancelled':
      return items.filter((i) => i.status === 'Cancelled');
  }
}

export function itemsForWorkType(items: WorkItem[], workType: WorkType): WorkItem[] {
  return items.filter((i) => i.work_type === workType);
}

export function isClosedGroupView(view: ViewKey): boolean {
  return view === 'done' || view === 'cancelled';
}

export function computeViewCounts(items: WorkItem[]): Record<ViewKey, number> {
  return {
    open: itemsForView(items, 'open').length,
    overdue: itemsForView(items, 'overdue').length,
    waiting: itemsForView(items, 'waiting').length,
    paused: itemsForView(items, 'paused').length,
    done: itemsForView(items, 'done').length,
    cancelled: itemsForView(items, 'cancelled').length,
  };
}

export function computeWorkTypeCounts(items: WorkItem[], workTypes: readonly WorkType[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const type of workTypes) {
    counts[type] = itemsForWorkType(items, type).length;
  }
  return counts;
}

export function overdueCount(items: WorkItem[]): number {
  return items.filter((i) => i.is_overdue).length;
}

export type { WorkItemStatus };
