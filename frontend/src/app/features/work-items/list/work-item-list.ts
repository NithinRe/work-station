import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, effect, inject, input, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { WorkItemsStore } from '../../../core/services/work-items-store.service';
import { VIEW_DEFS, type ViewKey } from '../../../core/models/view.model';
import type { Priority, WorkItem, WorkType } from '../../../core/models/work-item.model';
import { StatusTag } from '../../../shared/components/status-tag/status-tag';
import { PrioritySquare } from '../../../shared/components/priority-square/priority-square';
import { daysLate, overdueCount } from '../../../core/utils/work-item-grouping';
import { lateLabel } from '../../../core/utils/formats';
import { isTypingTarget } from '../../../core/utils/keyboard-guard';
import { EditDialog, type EditDialogData, type EditDialogResult } from '../dialogs/edit-dialog/edit-dialog';
import { DIALOG_MAX_HEIGHT, dialogWidth, FORM_DIALOG_WIDTH_PX } from '../../../core/utils/dialog-sizing';
import { Icon } from '../../../shared/components/icon/icon';
import { TruncateTooltip } from '../../../shared/directives/truncate-tooltip';

const PRIORITY_HEADING: Record<Priority, string> = {
  1: 'PRIORITY 1 · HIGH',
  2: 'PRIORITY 2 · MEDIUM',
  3: 'PRIORITY 3 · LOW',
};

@Component({
  selector: 'app-work-item-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, StatusTag, PrioritySquare, MatProgressSpinnerModule, Icon, TruncateTooltip],
  templateUrl: './work-item-list.html',
  styleUrl: './work-item-list.scss',
})
export class WorkItemList {
  protected readonly store = inject(WorkItemsStore);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly key = input<ViewKey | undefined>();
  readonly type = input<WorkType | undefined>();

  protected readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchBox');
  protected readonly priorityHeading = PRIORITY_HEADING;
  protected readonly today = new Date();

  constructor() {
    effect(() => {
      const key = this.key();
      const type = this.type();
      this.store.setSearch('');
      if (key) {
        this.store.setSelection({ kind: 'view', view: key });
      } else if (type) {
        this.store.setSelection({ kind: 'workType', workType: type });
      }
    });
  }

  protected get heading(): string {
    const type = this.type();
    if (type) return type;
    const key = this.key();
    return VIEW_DEFS.find((v) => v.key === key)?.label ?? 'Open';
  }

  protected get overdueInSelection(): number {
    return overdueCount(this.store.selectedItems());
  }

  protected daysLateFor(item: WorkItem): string {
    return lateLabel(daysLate(item.due_date, this.today));
  }

  protected onSearchInput(value: string): void {
    this.store.setSearch(value);
  }

  protected retry(): void {
    void this.store.load();
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (event.key !== '/') return;
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (isTypingTarget(event.target)) return;
    if (this.dialog.openDialogs.length > 0) return;
    event.preventDefault();
    this.searchInput()?.nativeElement.focus();
  }

  protected openCreateDialog(): void {
    const ref = this.dialog.open<EditDialog, EditDialogData, EditDialogResult>(EditDialog, {
      width: dialogWidth(FORM_DIALOG_WIDTH_PX),
      maxHeight: DIALOG_MAX_HEIGHT,
      autoFocus: 'first-tabbable',
      data: { mode: 'create' },
    });
    ref.afterClosed().subscribe((result) => {
      if (result?.item) {
        this.store.upsert(result.item);
        void this.router.navigate(['/items', result.item.work_item_id]);
      }
    });
    this.destroyRef.onDestroy(() => ref.close());
  }
}
