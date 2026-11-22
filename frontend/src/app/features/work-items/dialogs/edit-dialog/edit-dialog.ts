import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ReactiveFormsModule, FormControl, FormGroup, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { WorkItemsApiService } from '../../../../core/services/work-items-api.service';
import { WorkItemsStore } from '../../../../core/services/work-items-store.service';
import { WORK_TYPES, type Priority, type WorkItem, type WorkType } from '../../../../core/models/work-item.model';
import { Icon } from '../../../../shared/components/icon/icon';
import { SaveLabel } from '../../../../shared/components/save-label/save-label';
import { confirmSavedThenClose } from '../../../../core/utils/saved-feedback';

export type EditDialogData = { mode: 'create' } | { mode: 'edit'; item: WorkItem };
export interface EditDialogResult {
  item: WorkItem;
}

interface EditForm {
  title: FormControl<string>;
  work_type: FormControl<WorkType | null>;
  requester: FormControl<string>;
  status: FormControl<'Active' | 'Waiting'>;
  priority: FormControl<Priority>;
  due_date: FormControl<string>;
  next_action: FormControl<string>;
  current_understanding: FormControl<string>;
  change_reason: FormControl<string>;
}

@Component({
  selector: 'app-edit-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatAutocompleteModule,
    CdkTextareaAutosize,
    Icon,
    SaveLabel,
  ],
  templateUrl: './edit-dialog.html',
  styleUrls: ['../../../../shared/styles/dialog-shared.scss', '../../../../shared/styles/form.scss', './edit-dialog.scss'],
})
export class EditDialog {
  protected readonly data = inject<EditDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<EditDialog, EditDialogResult>);
  private readonly api = inject(WorkItemsApiService);
  private readonly store = inject(WorkItemsStore);

  protected readonly workTypes = WORK_TYPES;
  protected readonly priorities: Priority[] = [1, 2, 3];
  // The form shows compact "1 H / 2 M / 3 L" choices (D56); these full names are the
  // accessible names and tooltips, so the meaning of each value never changes.
  protected readonly priorityNames: Record<Priority, string> = { 1: 'High', 2: 'Medium', 3: 'Low' };
  protected readonly statusOptions: Array<'Active' | 'Waiting'> = ['Active', 'Waiting'];
  protected readonly saving = signal(false);
  /** True for the moment "✓ Saved" shows, before the dialog closes (D68). */
  protected readonly saved = signal(false);
  protected readonly isEdit = this.data.mode === 'edit';
  protected readonly item = this.data.mode === 'edit' ? this.data.item : null;
  protected readonly isClosedItem = this.item ? this.item.status === 'Done' || this.item.status === 'Cancelled' : false;

  private readonly initialPriority = this.item?.priority ?? 2;
  private readonly initialDueDate = this.item?.due_date ?? '';

  protected readonly requesterOptions = computed(() => this.store.requesterSuggestions());

  protected readonly form = new FormGroup<EditForm>({
    title: new FormControl(this.item?.title ?? '', { nonNullable: true, validators: [Validators.required] }),
    work_type: new FormControl<WorkType | null>(this.item?.work_type ?? null, { validators: [Validators.required] }),
    requester: new FormControl(this.item?.requester ?? '', { nonNullable: true, validators: [Validators.required] }),
    status: new FormControl<'Active' | 'Waiting'>('Active', { nonNullable: true }),
    priority: new FormControl<Priority>(this.initialPriority, { nonNullable: true }),
    due_date: new FormControl(this.initialDueDate, { nonNullable: true, validators: [Validators.required] }),
    next_action: new FormControl(this.item?.next_action ?? '', { nonNullable: true }),
    current_understanding: new FormControl(this.item?.current_understanding ?? '', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    change_reason: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    // Next action is required while the item is open (D23); closed items keep it null
    // and the field is hidden entirely (see template).
    if (!this.isEdit || !this.isClosedItem) {
      this.form.controls.next_action.addValidators(Validators.required);
      this.form.controls.next_action.updateValueAndValidity({ emitEvent: false });
    }
  }

  /** D14: the optional reason box only appears once priority or due date actually changed. */
  protected readonly showChangeReason = computed(() => {
    if (!this.isEdit) return false;
    const priority = this.form.controls.priority.value;
    const dueDate = this.form.controls.due_date.value;
    return priority !== this.initialPriority || dueDate !== this.initialDueDate;
  });

  async save(): Promise<void> {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const v = this.form.getRawValue();
    try {
      let item: WorkItem;
      if (this.isEdit && this.item) {
        item = await this.api.edit(this.item.work_item_id, {
          title: v.title,
          work_type: v.work_type ?? undefined,
          requester: v.requester,
          current_understanding: v.current_understanding,
          next_action: this.isClosedItem ? undefined : v.next_action,
          priority: v.priority,
          due_date: v.due_date,
          change_reason: this.showChangeReason() && v.change_reason.trim() ? v.change_reason.trim() : undefined,
        });
      } else {
        item = await this.api.create({
          title: v.title,
          work_type: v.work_type as WorkType,
          requester: v.requester,
          current_understanding: v.current_understanding,
          next_action: v.next_action,
          due_date: v.due_date,
          priority: v.priority,
          status: v.status,
        });
      }
      await confirmSavedThenClose(this.ref, this.saved, { item });
    } catch {
      // Interceptor already surfaced the error in a snackbar; keep the dialog open
      // with the user's input so they can fix it and retry.
    } finally {
      this.saving.set(false);
    }
  }

  discard(): void {
    this.ref.close();
  }
}
