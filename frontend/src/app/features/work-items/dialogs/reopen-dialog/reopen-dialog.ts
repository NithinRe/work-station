import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { WorkItemsApiService } from '../../../../core/services/work-items-api.service';
import type { WorkItem } from '../../../../core/models/work-item.model';
import { Icon } from '../../../../shared/components/icon/icon';
import { SaveLabel } from '../../../../shared/components/save-label/save-label';
import { confirmSavedThenClose } from '../../../../core/utils/saved-feedback';

export interface ReopenDialogData {
  item: WorkItem;
}
export interface ReopenDialogResult {
  item: WorkItem;
}

@Component({
  selector: 'app-reopen-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, Icon, SaveLabel],
  templateUrl: './reopen-dialog.html',
  styleUrls: ['../../../../shared/styles/dialog-shared.scss', '../../../../shared/styles/form.scss'],
})
export class ReopenDialog {
  protected readonly data = inject<ReopenDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<ReopenDialog, ReopenDialogResult>);
  private readonly api = inject(WorkItemsApiService);

  protected readonly item = this.data.item;
  protected readonly saving = signal(false);
  /** True for the moment "✓ Saved" shows, before the dialog closes (D68). */
  protected readonly saved = signal(false);
  protected readonly nextAction = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  protected readonly reason = new FormControl('', { nonNullable: true });

  async save(): Promise<void> {
    if (!this.nextAction.value.trim() || this.saving()) {
      this.nextAction.markAsTouched();
      return;
    }
    this.saving.set(true);
    try {
      const item = await this.api.reopen(this.item.work_item_id, {
        next_action: this.nextAction.value.trim(),
        reason: this.reason.value.trim() ? this.reason.value.trim() : undefined,
      });
      await confirmSavedThenClose(this.ref, this.saved, { item });
    } catch {
      // Interceptor already surfaced the error; keep the dialog open with the input.
    } finally {
      this.saving.set(false);
    }
  }

  keepClosed(): void {
    this.ref.close();
  }
}
