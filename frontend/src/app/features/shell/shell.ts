import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { WorkItemsStore } from '../../core/services/work-items-store.service';
import { ServerStatusService } from '../../core/services/server-status.service';
import { VIEW_DEFS } from '../../core/models/view.model';
import { Icon } from '../../shared/components/icon/icon';
import { Logo } from '../../shared/components/logo/logo';
import { WORK_TYPES } from '../../core/models/work-item.model';
import { isTypingTarget } from '../../core/utils/keyboard-guard';
import {
  readStoredCollapsed,
  safeStorage,
  SIDEBAR_STORAGE_KEY,
  WORK_TYPES_STORAGE_KEY,
  writeStoredCollapsed,
} from '../../core/utils/collapse-storage';
import { EditDialog, type EditDialogData, type EditDialogResult } from '../work-items/dialogs/edit-dialog/edit-dialog';
import { ShortcutsDialog } from '../../shared/components/shortcuts-dialog/shortcuts-dialog';
import {
  DIALOG_MAX_HEIGHT,
  dialogWidth,
  FORM_DIALOG_WIDTH_PX,
  SHORTCUTS_DIALOG_WIDTH_PX,
} from '../../core/utils/dialog-sizing';

@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, Logo],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell implements OnInit {
  protected readonly store = inject(WorkItemsStore);
  protected readonly serverStatus = inject(ServerStatusService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly viewDefs = VIEW_DEFS;
  protected readonly workTypes = WORK_TYPES;

  // D61: the owner can collapse the sidebar to its icon rail on wide windows too.
  // Under 900px it is always the rail (D55), whatever this says.
  protected readonly sidebarCollapsed = signal(readStoredCollapsed(safeStorage(), SIDEBAR_STORAGE_KEY));

  // D68: transitions switch on at the first toggle, so the saved state paints
  // without animating on page load.
  protected readonly sidebarAnimated = signal(false);

  // D69: the WORK TYPE list can be folded away; remembered like the sidebar.
  protected readonly workTypesCollapsed = signal(readStoredCollapsed(safeStorage(), WORK_TYPES_STORAGE_KEY));

  protected toggleWorkTypes(): void {
    this.workTypesCollapsed.update((collapsed) => !collapsed);
    writeStoredCollapsed(safeStorage(), WORK_TYPES_STORAGE_KEY, this.workTypesCollapsed());
  }

  protected toggleSidebar(): void {
    this.sidebarAnimated.set(true);
    this.sidebarCollapsed.update((collapsed) => !collapsed);
    writeStoredCollapsed(safeStorage(), SIDEBAR_STORAGE_KEY, this.sidebarCollapsed());
  }

  ngOnInit(): void {
    void this.store.load();
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (isTypingTarget(event.target)) return;
    if (this.dialog.openDialogs.length > 0) return;

    if (event.key === 'n') {
      event.preventDefault();
      this.openCreateDialog();
    } else if (event.key === '?') {
      event.preventDefault();
      this.openShortcutsDialog();
    }
  }

  private openShortcutsDialog(): void {
    const ref = this.dialog.open(ShortcutsDialog, {
      width: dialogWidth(SHORTCUTS_DIALOG_WIDTH_PX),
      maxHeight: DIALOG_MAX_HEIGHT,
      // Nothing to fill in, so focus the dialog itself: focusing the close button
      // would show its focus ring the moment "?" opens the list.
      autoFocus: 'dialog',
    });
    this.destroyRef.onDestroy(() => ref.close());
  }

  openCreateDialog(): void {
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
