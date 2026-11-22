// Sidebar "views" (D43): fixed quick views plus one entry per work type.
// Order matches docs/design screens/project/List.dc.html. Each view's icon is drawn
// by shared/components/icon, keyed by the view (D60).

export const VIEW_KEYS = ['open', 'overdue', 'waiting', 'paused', 'done', 'cancelled'] as const;
export type ViewKey = (typeof VIEW_KEYS)[number];

export interface ViewDef {
  key: ViewKey;
  label: string;
}

export const VIEW_DEFS: ViewDef[] = [
  { key: 'open', label: 'Open' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'waiting', label: 'Waiting' },
  { key: 'paused', label: 'Paused' },
  { key: 'done', label: 'Done' },
  { key: 'cancelled', label: 'Cancelled' },
];
