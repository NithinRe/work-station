import { Injectable, computed, inject, signal } from '@angular/core';
import { WorkItemsApiService } from './work-items-api.service';
import type { WorkItem, WorkType } from '../models/work-item.model';
import { WORK_TYPES } from '../models/work-item.model';
import type { ViewKey } from '../models/view.model';
import {
  computeViewCounts,
  computeWorkTypeCounts,
  groupByPriority,
  itemsForView,
  itemsForWorkType,
  matchesSearch,
  sortByUpdatedDesc,
  type PriorityGroup,
} from '../utils/work-item-grouping';
import { errorMessage } from '../utils/error-message';

export type ActiveSelection = { kind: 'view'; view: ViewKey } | { kind: 'workType'; workType: WorkType };

/** Single source of truth for the work item list (D43: one GET /api/work-items call,
 *  everything else — filtering, grouping, counts — computed on the client). Detail
 *  fetches its own full record (events/artifacts) separately via the API service. */
@Injectable({ providedIn: 'root' })
export class WorkItemsStore {
  private readonly api = inject(WorkItemsApiService);

  private readonly _items = signal<WorkItem[]>([]);
  private readonly _loading = signal(false);
  private readonly _error = signal<string | null>(null);
  private readonly _loaded = signal(false);
  private readonly _search = signal('');
  private readonly _selection = signal<ActiveSelection>({ kind: 'view', view: 'open' });

  readonly items = this._items.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly loaded = this._loaded.asReadonly();
  readonly search = this._search.asReadonly();
  readonly selection = this._selection.asReadonly();

  readonly isFirstVisit = computed(() => this._loaded() && this._items().length === 0);

  readonly viewCounts = computed(() => computeViewCounts(this._items()));
  readonly workTypeCounts = computed(() => computeWorkTypeCounts(this._items(), WORK_TYPES));

  /** The items behind the current sidebar selection, unfiltered by search — this is
   *  what Detail's prev/next and "N of M" walk through. */
  readonly selectedItems = computed<WorkItem[]>(() => {
    const sel = this._selection();
    const all = this._items();
    const raw = sel.kind === 'view' ? itemsForView(all, sel.view) : itemsForWorkType(all, sel.workType);
    const closed = sel.kind === 'view' && (sel.view === 'done' || sel.view === 'cancelled');
    return closed ? sortByUpdatedDesc(raw) : raw;
  });

  /** What the List screen renders: search applied, then grouped by priority for open
   *  groups or left as a flat newest-first list for Done/Cancelled (D36). */
  readonly searchedItems = computed<WorkItem[]>(() => {
    const q = this._search();
    return this.selectedItems().filter((i) => matchesSearch(i, q));
  });

  readonly isClosedSelection = computed(() => {
    const sel = this._selection();
    return sel.kind === 'view' && (sel.view === 'done' || sel.view === 'cancelled');
  });

  readonly groupedItems = computed<PriorityGroup[]>(() => {
    if (this.isClosedSelection()) return [];
    return groupByPriority(this.searchedItems());
  });

  setSelection(selection: ActiveSelection): void {
    this._selection.set(selection);
  }

  setSearch(query: string): void {
    this._search.set(query);
  }

  async load(): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    try {
      const items = await this.api.list();
      this._items.set(items);
      this._loaded.set(true);
    } catch (err) {
      this._error.set(errorMessage(err));
    } finally {
      this._loading.set(false);
    }
  }

  /** Merge one item returned by a write endpoint into the cached list, so counts and
   *  the list screen stay correct without a full reload. */
  upsert(item: WorkItem): void {
    const current = this._items();
    const idx = current.findIndex((i) => i.work_item_id === item.work_item_id);
    if (idx === -1) {
      this._items.set([...current, item]);
    } else {
      const next = current.slice();
      next[idx] = item;
      this._items.set(next);
    }
  }

  remove(workItemId: string): void {
    this._items.set(this._items().filter((i) => i.work_item_id !== workItemId));
  }

  requesterSuggestions(): string[] {
    const seen = new Set<string>();
    for (const item of this._items()) {
      const name = item.requester.trim();
      if (name) seen.add(name);
    }
    return [...seen].sort((a, b) => a.localeCompare(b));
  }
}
