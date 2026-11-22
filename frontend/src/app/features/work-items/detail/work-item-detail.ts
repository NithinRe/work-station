import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, computed, effect, inject, input, signal } from '@angular/core';
import { SlicePipe } from '@angular/common';
import { Router } from '@angular/router';
import { Clipboard } from '@angular/cdk/clipboard';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { WorkItemsApiService } from '../../../core/services/work-items-api.service';
import { WorkItemsStore } from '../../../core/services/work-items-store.service';
import type { WorkEvent, WorkItemDetail as WorkItemDetailModel } from '../../../core/models/work-item.model';
import { StatusTag } from '../../../shared/components/status-tag/status-tag';
import { PrioritySquare } from '../../../shared/components/priority-square/priority-square';
import { Icon } from '../../../shared/components/icon/icon';
import { EventIcon } from '../../../shared/components/icon/event-icon';
import { ConfirmDialog, type ConfirmDialogData } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { priorityLabel } from '../../../core/utils/formats';
import { isWebLink } from '../../../core/utils/link-target';
import { isTypingTarget } from '../../../core/utils/keyboard-guard';
import { EditDialog, type EditDialogData, type EditDialogResult } from '../dialogs/edit-dialog/edit-dialog';
import { UpdateDialog, type UpdateDialogData, type UpdateDialogResult } from '../dialogs/update-dialog/update-dialog';
import { DoneDialog, type DoneDialogData, type DoneDialogResult } from '../dialogs/done-dialog/done-dialog';
import { CancelDialog, type CancelDialogData, type CancelDialogResult } from '../dialogs/cancel-dialog/cancel-dialog';
import { ReopenDialog, type ReopenDialogData, type ReopenDialogResult } from '../dialogs/reopen-dialog/reopen-dialog';
import { DeleteDialog, type DeleteDialogData, type DeleteDialogResult } from '../dialogs/delete-dialog/delete-dialog';
import { LinkDialog, type LinkDialogData, type LinkDialogResult } from '../dialogs/link-dialog/link-dialog';
import { EventEditForm } from './event-edit-form/event-edit-form';
import {
  CONFIRM_DIALOG_WIDTH_PX,
  DIALOG_MAX_HEIGHT,
  dialogWidth,
  FORM_DIALOG_WIDTH_PX,
  LINK_DIALOG_WIDTH_PX,
} from '../../../core/utils/dialog-sizing';
import { pause, SAVED_CONFIRMATION_MS } from '../../../core/utils/saved-feedback';
import { TruncateTooltip } from '../../../shared/directives/truncate-tooltip';
import {
  FACTS_PANEL_STORAGE_KEY,
  readStoredCollapsed,
  safeStorage,
  writeStoredCollapsed,
} from '../../../core/utils/collapse-storage';

@Component({
  selector: 'app-work-item-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StatusTag, PrioritySquare, MatMenuModule, MatButtonModule, SlicePipe, EventEditForm, Icon, EventIcon, TruncateTooltip],
  templateUrl: './work-item-detail.html',
  styleUrls: ['./work-item-detail.scss', './facts-panel.scss'],
})
export class WorkItemDetail {
  private readonly api = inject(WorkItemsApiService);
  protected readonly store = inject(WorkItemsStore);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly clipboard = inject(Clipboard);
  private readonly snackBar = inject(MatSnackBar);

  readonly id = input<string | undefined>();

  protected readonly detail = signal<WorkItemDetailModel | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly isWebLink = isWebLink;
  protected readonly priorityLabel = priorityLabel;

  // D68: the facts panel can collapse to a slim rail on the right (status dot and
  // priority stay visible). Remembered across items and visits; the slide only
  // animates after the first toggle, so opening an item never animates.
  protected readonly factsCollapsed = signal(readStoredCollapsed(safeStorage(), FACTS_PANEL_STORAGE_KEY));
  protected readonly factsAnimated = signal(false);

  protected toggleFacts(): void {
    this.factsAnimated.set(true);
    this.factsCollapsed.update((collapsed) => !collapsed);
    writeStoredCollapsed(safeStorage(), FACTS_PANEL_STORAGE_KEY, this.factsCollapsed());
  }

  protected readonly index = computed(() => {
    const item = this.detail();
    if (!item) return -1;
    return this.store.selectedItems().findIndex((i) => i.work_item_id === item.work_item_id);
  });
  protected readonly total = computed(() => this.store.selectedItems().length);
  protected readonly hasPrev = computed(() => this.index() > 0);
  protected readonly hasNext = computed(() => this.index() >= 0 && this.index() < this.total() - 1);

  constructor() {
    effect(() => {
      const id = this.id();
      if (id) void this.load(id);
    });
  }

  private async load(id: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const item = await this.api.get(id);
      this.detail.set(item);
    } catch {
      this.error.set('Could not load this work item.');
    } finally {
      this.loading.set(false);
    }
  }

  private async reload(): Promise<void> {
    const item = this.detail();
    if (item) await this.load(item.work_item_id);
    void this.store.load();
  }

  protected goBack(): void {
    const sel = this.store.selection();
    const link = sel.kind === 'view' ? ['/view', sel.view] : ['/type', sel.workType];
    void this.router.navigate(link);
  }

  protected goPrev(): void {
    const items = this.store.selectedItems();
    const idx = this.index();
    if (idx > 0) void this.router.navigate(['/items', items[idx - 1].work_item_id]);
  }

  protected goNext(): void {
    const items = this.store.selectedItems();
    const idx = this.index();
    if (idx >= 0 && idx < items.length - 1) void this.router.navigate(['/items', items[idx + 1].work_item_id]);
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (isTypingTarget(event.target)) return;
    if (this.dialog.openDialogs.length > 0) return;

    switch (event.key) {
      case 'ArrowUp':
        event.preventDefault();
        this.goPrev();
        break;
      case 'ArrowDown':
        event.preventDefault();
        this.goNext();
        break;
      case 'Escape':
        event.preventDefault();
        this.goBack();
        break;
      case 'u':
        if (this.detail() && this.isOpen()) {
          event.preventDefault();
          this.openUpdateDialog();
        }
        break;
      case 'e':
        if (this.detail()) {
          event.preventDefault();
          this.openEditDialog();
        }
        break;
    }
  }

  protected isOpen(): boolean {
    const status = this.detail()?.status;
    return status === 'Active' || status === 'Waiting' || status === 'Paused';
  }

  protected isClosed(): boolean {
    const status = this.detail()?.status;
    return status === 'Done' || status === 'Cancelled';
  }

  protected canCancel(): boolean {
    return this.isOpen();
  }

  protected copyPath(path: string): void {
    this.clipboard.copy(path);
    this.snackBar.open('Path copied.', undefined, { duration: 2500 });
  }

  // ---- dialogs ----

  protected openEditDialog(): void {
    const item = this.detail();
    if (!item) return;
    const ref = this.dialog.open<EditDialog, EditDialogData, EditDialogResult>(EditDialog, {
      width: dialogWidth(FORM_DIALOG_WIDTH_PX),
      maxHeight: DIALOG_MAX_HEIGHT,
      autoFocus: 'first-tabbable',
      data: { mode: 'edit', item },
    });
    ref.afterClosed().subscribe((result) => {
      if (result?.item) {
        this.store.upsert(result.item);
        void this.reload();
      }
    });
    this.destroyRef.onDestroy(() => ref.close());
  }

  protected openUpdateDialog(): void {
    const item = this.detail();
    if (!item) return;
    const ref = this.dialog.open<UpdateDialog, UpdateDialogData, UpdateDialogResult>(UpdateDialog, {
      width: dialogWidth(FORM_DIALOG_WIDTH_PX),
      maxHeight: DIALOG_MAX_HEIGHT,
      autoFocus: 'first-tabbable',
      data: { item },
    });
    ref.afterClosed().subscribe((result) => {
      if (result?.item) {
        this.store.upsert(result.item);
        void this.reload();
      }
    });
    this.destroyRef.onDestroy(() => ref.close());
  }

  protected openDoneDialog(): void {
    const item = this.detail();
    if (!item) return;
    const ref = this.dialog.open<DoneDialog, DoneDialogData, DoneDialogResult>(DoneDialog, {
      width: dialogWidth(CONFIRM_DIALOG_WIDTH_PX),
      maxHeight: DIALOG_MAX_HEIGHT,
      data: { item },
    });
    ref.afterClosed().subscribe((result) => {
      if (result?.item) {
        this.store.upsert(result.item);
        void this.reload();
      }
    });
    this.destroyRef.onDestroy(() => ref.close());
  }

  protected openCancelDialog(): void {
    const item = this.detail();
    if (!item) return;
    const ref = this.dialog.open<CancelDialog, CancelDialogData, CancelDialogResult>(CancelDialog, {
      width: dialogWidth(CONFIRM_DIALOG_WIDTH_PX),
      maxHeight: DIALOG_MAX_HEIGHT,
      data: { item },
    });
    ref.afterClosed().subscribe((result) => {
      if (result?.item) {
        this.store.upsert(result.item);
        void this.reload();
      }
    });
    this.destroyRef.onDestroy(() => ref.close());
  }

  protected openReopenDialog(): void {
    const item = this.detail();
    if (!item) return;
    const ref = this.dialog.open<ReopenDialog, ReopenDialogData, ReopenDialogResult>(ReopenDialog, {
      width: dialogWidth(CONFIRM_DIALOG_WIDTH_PX),
      maxHeight: DIALOG_MAX_HEIGHT,
      data: { item },
    });
    ref.afterClosed().subscribe((result) => {
      if (result?.item) {
        this.store.upsert(result.item);
        void this.reload();
      }
    });
    this.destroyRef.onDestroy(() => ref.close());
  }

  protected openDeleteDialog(): void {
    const item = this.detail();
    if (!item) return;
    const ref = this.dialog.open<DeleteDialog, DeleteDialogData, DeleteDialogResult>(DeleteDialog, {
      width: dialogWidth(CONFIRM_DIALOG_WIDTH_PX),
      maxHeight: DIALOG_MAX_HEIGHT,
      data: { item, eventCount: item.events.length, artifactCount: item.artifacts.length },
    });
    ref.afterClosed().subscribe((result) => {
      if (result?.deleted) {
        this.store.remove(item.work_item_id);
        this.goBack();
      } else if (result?.cancelledInstead) {
        this.openCancelDialog();
      }
    });
    this.destroyRef.onDestroy(() => ref.close());
  }

  protected openAddLinkDialog(): void {
    const item = this.detail();
    if (!item) return;
    const ref = this.dialog.open<LinkDialog, LinkDialogData, LinkDialogResult>(LinkDialog, {
      width: dialogWidth(LINK_DIALOG_WIDTH_PX),
      maxHeight: DIALOG_MAX_HEIGHT,
      data: { workItemId: item.work_item_id, itemTitle: item.title },
    });
    ref.afterClosed().subscribe((result) => {
      if (result?.saved) void this.reload();
    });
    this.destroyRef.onDestroy(() => ref.close());
  }

  protected openEditLinkDialog(artifactId: string, fileName: string, link: string, description: string | null): void {
    const item = this.detail();
    if (!item) return;
    const ref = this.dialog.open<LinkDialog, LinkDialogData, LinkDialogResult>(LinkDialog, {
      width: dialogWidth(LINK_DIALOG_WIDTH_PX),
      maxHeight: DIALOG_MAX_HEIGHT,
      data: {
        workItemId: item.work_item_id,
        itemTitle: item.title,
        artifact: { artifact_id: artifactId, file_name: fileName, link, description },
      },
    });
    ref.afterClosed().subscribe((result) => {
      if (result?.saved) void this.reload();
    });
    this.destroyRef.onDestroy(() => ref.close());
  }

  protected async removeLink(artifactId: string, fileName: string): Promise<void> {
    const ref = this.dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
      width: dialogWidth(CONFIRM_DIALOG_WIDTH_PX),
      maxHeight: DIALOG_MAX_HEIGHT,
      data: {
        title: 'Remove this link?',
        message: `"${fileName}" will be removed from this work item. This can't be undone.`,
        confirmLabel: 'Remove',
        danger: true,
      },
    });
    const confirmed = await new Promise<boolean>((resolve) => {
      ref.afterClosed().subscribe((v) => resolve(!!v));
    });
    if (!confirmed) return;
    try {
      await this.api.removeArtifact(artifactId);
      await this.reload();
    } catch {
      // Snackbar already shown by the error interceptor.
    }
  }

  // ---- history event editing ----

  protected readonly editingEventId = signal<string | null>(null);
  /** The history entry showing "✓ Saved" before its editor closes (D68). */
  protected readonly savedEventId = signal<string | null>(null);

  protected startEditEvent(event: WorkEvent): void {
    this.editingEventId.set(event.event_id);
  }

  protected cancelEditEvent(): void {
    this.editingEventId.set(null);
  }

  protected async saveEditEvent(
    event: WorkEvent,
    summary: string,
    reason: string,
    gitCommit: string,
    eventAt: string | null,
  ): Promise<void> {
    try {
      await this.api.editEvent(event.event_id, {
        summary: summary.trim(),
        reason: reason.trim() ? reason.trim() : undefined,
        git_commit: gitCommit.trim() ? gitCommit.trim() : undefined,
        event_at: eventAt ?? undefined,
      });
      this.savedEventId.set(event.event_id);
      await pause(SAVED_CONFIRMATION_MS);
      this.savedEventId.set(null);
      this.editingEventId.set(null);
      await this.reload();
    } catch {
      // Snackbar already shown by the error interceptor; keep the editor open.
    }
  }
}
