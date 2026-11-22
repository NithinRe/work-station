// Which "What happened?" choices the Update dialog may offer for a given item status
// (D10, D37, docs/api-contract.md: Pause only from Active/Waiting, Resume only from
// Paused). The item must already be open — Done/Cancelled items never reach this
// dialog (the Detail screen hides Update for closed items).
import type { WorkEventType, WorkItemStatus } from '../models/work-item.model';

export function validUpdateEventTypes(status: WorkItemStatus): WorkEventType[] {
  const always: WorkEventType[] = ['Discovery', 'Update', 'Decision'];
  if (status === 'Paused') return [...always, 'Resume'];
  if (status === 'Active' || status === 'Waiting') return [...always, 'Pause'];
  // Done/Cancelled: no valid choices — caller must not open the dialog.
  return always;
}

/** Pause/Resume require a non-blank reason (D30); the API rejects a blank one either way. */
export function reasonRequiredFor(eventType: WorkEventType): boolean {
  return eventType === 'Pause' || eventType === 'Resume';
}

/** The Active/Waiting + due-date row is hidden once Pause/Resume is picked (D45) —
 *  those events set status themselves — and whenever the item is already Paused. */
export function showStatusRow(eventType: WorkEventType): boolean {
  return eventType !== 'Pause' && eventType !== 'Resume';
}
