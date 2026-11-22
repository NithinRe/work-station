import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { EventIcon } from '../../../../shared/components/icon/event-icon';
import { WorkItemsApiService } from '../../../../core/services/work-items-api.service';
import type { WorkEventType, WorkItem } from '../../../../core/models/work-item.model';
import { reasonRequiredFor, showStatusRow, validUpdateEventTypes } from '../../../../core/utils/update-event-types';
import { Icon } from '../../../../shared/components/icon/icon';
import { SaveLabel } from '../../../../shared/components/save-label/save-label';
import { confirmSavedThenClose } from '../../../../core/utils/saved-feedback';

export interface UpdateDialogData {
  item: WorkItem;
}
export interface UpdateDialogResult {
  item: WorkItem;
}

const TYPE_HINTS: Record<WorkEventType, string> = {
  Discovery: 'You learned something new about the work.',
  Update: 'Progress or a change worth remembering.',
  Decision: 'Something was decided, by you or someone else.',
  Pause: 'You are stopping this for now. A reason is required.',
  Resume: 'You are picking this back up. A reason is required.',
};

@Component({
  selector: 'app-update-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    CdkTextareaAutosize,
    EventIcon,
    Icon,
    SaveLabel,
  ],
  templateUrl: './update-dialog.html',
  styleUrls: ['../../../../shared/styles/dialog-shared.scss', '../../../../shared/styles/form.scss', './update-dialog.scss'],
})
export class UpdateDialog {
  protected readonly data = inject<UpdateDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<UpdateDialog, UpdateDialogResult>);
  private readonly api = inject(WorkItemsApiService);

  protected readonly item = this.data.item;
  protected readonly saving = signal(false);
  /** True for the moment "✓ Saved" shows, before the dialog closes (D68). */
  protected readonly saved = signal(false);
  protected readonly showEarlier = signal(false);
  protected readonly showGitCommit = signal(false);
  protected readonly typeOptions = validUpdateEventTypes(this.item.status);
  protected readonly statusOptions: Array<'Active' | 'Waiting'> = ['Active', 'Waiting'];

  protected readonly eventType = signal<WorkEventType>(
    this.typeOptions.includes('Update') ? 'Update' : this.typeOptions[0],
  );

  protected readonly typeHint = computed(() => TYPE_HINTS[this.eventType()]);
  protected readonly isPauseOrResume = computed(() => {
    const t = this.eventType();
    return t === 'Pause' || t === 'Resume';
  });
  protected readonly reasonRequired = computed(() => reasonRequiredFor(this.eventType()));
  protected readonly showStatus = computed(() => showStatusRow(this.eventType()) && this.item.status !== 'Paused');
  protected readonly pauseNotice = computed(() => {
    if (this.eventType() !== 'Pause') return null;
    return `Saving changes the status from ${this.item.status} to Paused.`;
  });
  protected readonly resumeNotice = computed(() => {
    if (this.eventType() !== 'Resume') return null;
    return 'Saving changes the status from Paused to Active.';
  });

  protected readonly form = new FormGroup({
    summary: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    reason: new FormControl('', { nonNullable: true }),
    current_understanding: new FormControl(this.item.current_understanding, {
      nonNullable: true,
      validators: [Validators.required],
    }),
    next_action: new FormControl(this.item.next_action ?? '', { nonNullable: true, validators: [Validators.required] }),
    status: new FormControl<'Active' | 'Waiting'>(this.item.status === 'Waiting' ? 'Waiting' : 'Active', {
      nonNullable: true,
    }),
    due_date: new FormControl(this.item.due_date, { nonNullable: true }),
    event_at: new FormControl('', { nonNullable: true }),
    git_commit: new FormControl('', { nonNullable: true }),
  });

  pickType(type: WorkEventType): void {
    this.eventType.set(type);
  }

  async save(): Promise<void> {
    const reasonCtrl = this.form.controls.reason;
    if (this.reasonRequired() && !reasonCtrl.value.trim()) {
      reasonCtrl.markAsTouched();
      return;
    }
    if (this.form.controls.summary.invalid || this.form.controls.current_understanding.invalid || this.form.controls.next_action.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.saving()) return;
    this.saving.set(true);
    const v = this.form.getRawValue();
    try {
      const item = await this.api.addUpdate(this.item.work_item_id, {
        event_type: this.eventType(),
        summary: v.summary.trim(),
        reason: v.reason.trim() ? v.reason.trim() : undefined,
        event_at: this.showEarlier() && v.event_at ? new Date(v.event_at).toISOString() : undefined,
        git_commit: this.showGitCommit() && v.git_commit.trim() ? v.git_commit.trim() : undefined,
        current_understanding: v.current_understanding,
        next_action: v.next_action,
        status: this.showStatus() ? v.status : undefined,
        due_date: this.showStatus() ? v.due_date : undefined,
      });
      await confirmSavedThenClose(this.ref, this.saved, { item });
    } catch {
      // Interceptor already surfaced the error; keep the dialog open with the input.
    } finally {
      this.saving.set(false);
    }
  }

  discard(): void {
    this.ref.close();
  }
}
