import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { Icon } from '../icon/icon';

export interface ConfirmDialogData {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
}

// Generic one-confirmation prompt (D27: artifact removal needs exactly one
// confirmation). Kept intentionally small — the bigger flows (Done/Cancel/Reopen/
// Delete) have their own purpose-built dialogs with more context than yes/no.
// D65: uses the same frame as every other dialog (header with close button, padded
// content, pinned footer) from shared/styles/dialog-shared.scss. Focus starts on
// Cancel, so pressing Enter by accident never removes anything.
@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogModule, MatButtonModule, Icon],
  template: `
    <div class="dialog">
      <div class="dialog-header">
        <div class="header-text">
          <h2 mat-dialog-title class="dialog-title">{{ data.title }}</h2>
        </div>
        <button type="button" mat-icon-button aria-label="Close" (click)="ref.close(false)">
          <app-icon name="close" />
        </button>
      </div>

      <mat-dialog-content class="dialog-content">
        <p class="dialog-message">{{ data.message }}</p>
      </mat-dialog-content>

      <mat-dialog-actions class="dialog-actions">
        <span class="spacer"></span>
        <button type="button" mat-button cdkFocusInitial (click)="ref.close(false)">
          {{ data.cancelLabel ?? 'Cancel' }}
        </button>
        <button
          type="button"
          mat-flat-button
          [attr.color]="data.danger ? 'warn' : null"
          (click)="ref.close(true)"
        >
          {{ data.confirmLabel }}
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styleUrls: ['../../styles/dialog-shared.scss'],
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject(MatDialogRef<ConfirmDialog, boolean>);
}
