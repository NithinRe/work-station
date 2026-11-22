import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { WorkItemsApiService } from '../../../../core/services/work-items-api.service';
import type { WorkItem } from '../../../../core/models/work-item.model';
import { Icon } from '../../../../shared/components/icon/icon';
import { SaveLabel } from '../../../../shared/components/save-label/save-label';
import { confirmSavedThenClose } from '../../../../core/utils/saved-feedback';

export interface DoneDialogData {
  item: WorkItem;
}
export interface DoneDialogResult {
  item: WorkItem;
}

@Component({
  selector: 'app-done-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, CdkTextareaAutosize, Icon, SaveLabel],
  templateUrl: './done-dialog.html',
  styleUrls: ['../../../../shared/styles/dialog-shared.scss', '../../../../shared/styles/form.scss'],
})
export class DoneDialog {
  protected readonly data = inject<DoneDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<DoneDialog, DoneDialogResult>);
  private readonly api = inject(WorkItemsApiService);

  protected readonly item = this.data.item;
  protected readonly saving = signal(false);
  /** True for the moment "✓ Saved" shows, before the dialog closes (D68). */
  protected readonly saved = signal(false);
  protected readonly note = new FormControl('', { nonNullable: true });

  async save(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    try {
      const item = await this.api.markDone(this.item.work_item_id, {
        completion_note: this.note.value.trim() ? this.note.value.trim() : undefined,
      });
      await confirmSavedThenClose(this.ref, this.saved, { item });
    } catch {
      // Interceptor already surfaced the error; keep the dialog open.
    } finally {
      this.saving.set(false);
    }
  }

  keepOpen(): void {
    this.ref.close();
  }
}
