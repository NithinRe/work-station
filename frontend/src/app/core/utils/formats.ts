import type { Priority } from '../models/work-item.model';

const PRIORITY_LABELS: Record<Priority, string> = { 1: 'High', 2: 'Medium', 3: 'Low' };

export function priorityLabel(priority: Priority): string {
  return PRIORITY_LABELS[priority];
}

/** "N day late" / "N days late" (docs/design screens/project/List.dc.html). */
export function lateLabel(days: number): string {
  return days === 1 ? '1 day late' : `${days} days late`;
}
