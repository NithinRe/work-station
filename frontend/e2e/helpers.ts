import type { APIRequestContext, Page } from '@playwright/test';

// A handful of small, framework-free helpers shared by the journey specs. Every
// test creates the exact data it needs (via the real API, not the UI, when the UI
// path itself isn't what's under test) so tests stay independent even though they
// share one backend/database for the whole run (see env.ts).

let counter = 0;

/** A title that won't collide with another test's data in the shared database. */
export function uniqueTitle(prefix: string): string {
  counter += 1;
  return `${prefix} ${Date.now()}-${counter}`;
}

export interface SeedWorkItemOptions {
  title?: string;
  work_type?: string;
  requester?: string;
  current_understanding?: string;
  next_action?: string;
  due_date?: string;
  priority?: 1 | 2 | 3;
  status?: 'Active' | 'Waiting';
}

export interface SeededWorkItem {
  work_item_id: string;
  title: string;
  [key: string]: unknown;
}

/** Creates a work item directly through the API — fast, deterministic setup for
 *  tests whose subject is a later action (Update, Cancel, Delete, ...), not the
 *  create form itself (that's covered by the create journey). */
export async function seedWorkItem(
  request: APIRequestContext,
  overrides: SeedWorkItemOptions = {},
): Promise<SeededWorkItem> {
  const body = {
    title: uniqueTitle('Seeded item'),
    work_type: 'Research',
    requester: 'E2E requester',
    current_understanding: 'Seeded by the e2e suite.',
    next_action: 'Do the seeded thing',
    due_date: '2027-01-01',
    priority: 2 as const,
    ...overrides,
  };
  const res = await request.post('/api/work-items', { data: body });
  if (!res.ok()) {
    throw new Error(`seedWorkItem failed: ${res.status()} ${await res.text()}`);
  }
  return res.json();
}

/** Navigates straight to a work item's detail page — used when the test's subject
 *  is what happens there, not the list-to-detail navigation itself. */
export async function gotoDetail(page: Page, workItemId: string): Promise<void> {
  await page.goto(`/items/${workItemId}`);
}
