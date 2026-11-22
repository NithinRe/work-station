import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { Icon } from '../icon/icon';
import { ShortcutList } from '../shortcut-list/shortcut-list';

// Opened with "?" from anywhere (D67): the same list the Settings page shows.
@Component({
  selector: 'app-shortcuts-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogModule, MatButtonModule, Icon, ShortcutList],
  template: `
    <div class="dialog">
      <div class="dialog-header">
        <div class="header-text">
          <h2 mat-dialog-title class="dialog-title">Keyboard shortcuts</h2>
        </div>
        <button type="button" mat-icon-button aria-label="Close" (click)="ref.close()">
          <app-icon name="close" />
        </button>
      </div>

      <mat-dialog-content class="dialog-content">
        <app-shortcut-list />
      </mat-dialog-content>
    </div>
  `,
  styleUrls: ['../../styles/dialog-shared.scss'],
})
export class ShortcutsDialog {
  protected readonly ref = inject(MatDialogRef<ShortcutsDialog>);
}
