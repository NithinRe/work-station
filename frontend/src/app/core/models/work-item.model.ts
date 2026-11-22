// Types mirror docs/api-contract.md (v2) and docs/data-model.md field-for-field.
// Field names stay exactly as the API sends them (e.g. current_understanding) so a
// response can be used as-is; screens relabel current_understanding to "Current
// context" for display only (D39) — the wire name never changes.

export const WORK_TYPES = [
  'Project',
  'Program management',
  'Data processing',
  'Ad-hoc request',
  'Research',
  'Prototype',
  'Support',
] as const;
export type WorkType = (typeof WORK_TYPES)[number];

export const OPEN_STATUSES = ['Active', 'Waiting', 'Paused'] as const;
export const CLOSED_STATUSES = ['Done', 'Cancelled'] as const;
export type WorkItemStatus = (typeof OPEN_STATUSES)[number] | (typeof CLOSED_STATUSES)[number];

export type Priority = 1 | 2 | 3;

export const EVENT_TYPES = ['Discovery', 'Update', 'Decision', 'Pause', 'Resume'] as const;
export type WorkEventType = (typeof EVENT_TYPES)[number];

export interface WorkItem {
  work_item_id: string;
  title: string;
  work_type: WorkType;
  requester: string;
  current_understanding: string;
  status: WorkItemStatus;
  priority: Priority;
  next_action: string | null;
  due_date: string; // YYYY-MM-DD
  created_at: string; // ISO 8601 UTC
  updated_at: string; // ISO 8601 UTC
  is_overdue: boolean;
}

export interface WorkEvent {
  event_id: string;
  work_item_id: string;
  event_type: WorkEventType;
  summary: string;
  reason: string | null;
  git_commit: string | null;
  event_at: string; // ISO 8601 UTC
}

export interface Artifact {
  artifact_id: string;
  work_item_id: string;
  file_name: string;
  link: string;
  description: string | null;
  created_at: string;
}

export interface WorkItemDetail extends WorkItem {
  events: WorkEvent[];
  artifacts: Artifact[];
}

// ---- Request payloads (docs/api-contract.md) ----

export interface CreateWorkItemRequest {
  title: string;
  work_type: WorkType;
  requester: string;
  current_understanding: string;
  next_action: string;
  due_date: string;
  priority?: Priority;
  status?: 'Active' | 'Waiting';
}

export interface EditWorkItemRequest {
  title?: string;
  work_type?: WorkType;
  requester?: string;
  current_understanding?: string;
  next_action?: string;
  priority?: Priority;
  due_date?: string;
  change_reason?: string;
}

export interface UpdateEventRequest {
  event_type: WorkEventType;
  summary: string;
  reason?: string;
  event_at?: string;
  git_commit?: string;
  current_understanding?: string;
  next_action?: string;
  status?: 'Active' | 'Waiting';
  due_date?: string;
}

export interface DoneRequest {
  completion_note?: string;
}

export interface CancelRequest {
  reason: string;
}

export interface ReopenRequest {
  next_action: string;
  reason?: string;
}

export interface DeleteRequest {
  confirm_title: string;
}

export interface EditEventRequest {
  summary?: string;
  reason?: string;
  git_commit?: string;
  event_at?: string;
}

export interface CreateArtifactRequest {
  file_name: string;
  link: string;
  description?: string;
}

export interface EditArtifactRequest {
  file_name?: string;
  link?: string;
  description?: string;
}

export interface ApiErrorBody {
  error: string;
}
