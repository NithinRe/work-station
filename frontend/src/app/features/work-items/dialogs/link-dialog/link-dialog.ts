import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { WorkItemsApiService } from '../../../../core/services/work-items-api.service';
import { isWebLink } from '../../../../core/utils/link-target';
import { Icon } from '../../../../shared/components/icon/icon';
import { SaveLabel } from '../../../../shared/components/save-label/save-label';
import { confirmSavedThenClose } from '../../../../core/utils/saved-feedback';

export interface LinkDialogData {
  workItemId: string;
  itemTitle: string;
  artifact?: { artifact_id: string; file_name: string; link: string; description: string | null };
}
export interface LinkDialogResult {
  saved: true;
}

@Component({
  selector: 'app-link-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, Icon, SaveLabel],
  templateUrl: './link-dialog.html',
  styleUrls: ['../../../../shared/styles/dialog-shared.scss', '../../../../shared/styles/form.scss', './link-dialog.scss'],
})
export class LinkDialog {
  protected readonly data = inject<LinkDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<LinkDialog, LinkDialogResult>);
  private readonly api = inject(WorkItemsApiService);

  protected readonly isEdit = !!this.data.artifact;
  protected readonly saving = signal(false);
  /** True for the moment "✓ Saved" shows, before the dialog closes (D68). */
  protected readonly saved = signal(false);

  protected readonly form = new FormGroup({
    file_name: new FormControl(this.data.artifact?.file_name ?? '', { nonNullable: true, validators: [Validators.required] }),
    link: new FormControl(this.data.artifact?.link ?? '', { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl(this.data.artifact?.description ?? '', { nonNullable: true }),
  });

  protected readonly linkValue = signal(this.data.artifact?.link ?? '');
  protected readonly isLocalPath = computed(() => !!this.linkValue().trim() && !isWebLink(this.linkValue()));

  onLinkInput(value: string): void {
    this.form.controls.link.setValue(value);
    this.linkValue.set(value);
  }

  async save(): Promise<void> {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const v = this.form.getRawValue();
    try {
      if (this.isEdit && this.data.artifact) {
        await this.api.editArtifact(this.data.artifact.artifact_id, {
          file_name: v.file_name,
          link: v.link,
          description: v.description.trim() ? v.description.trim() : undefined,
        });
      } else {
        await this.api.addArtifact(this.data.workItemId, {
          file_name: v.file_name,
          link: v.link,
          description: v.description.trim() ? v.description.trim() : undefined,
        });
      }
      await confirmSavedThenClose(this.ref, this.saved, { saved: true });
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
