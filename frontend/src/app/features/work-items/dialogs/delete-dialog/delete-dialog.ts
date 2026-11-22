import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { WorkItemsApiService } from '../../../../core/services/work-items-api.service';
import type { WorkItem } from '../../../../core/models/work-item.model';
import { Icon } from '../../../../shared/components/icon/icon';

export interface DeleteDialogData {
  item: WorkItem;
  eventCount: number;
  artifactCount: number;
}
export interface DeleteDialogResult {
  deleted?: true;
  cancelledInstead?: true;
}

// Two-step delete (D15): step 1 is an off-ramp toward Cancel; step 2 requires typing
// the exact title. Kept as one dialog component (not two chained MatDialogs) so state
// — which step, what's typed — doesn't need to round-trip through afterClosed().
@Component({
  selector: 'app-delete-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, Icon],
  templateUrl: './delete-dialog.html',
  styleUrls: ['../../../../shared/styles/dialog-shared.scss', '../../../../shared/styles/form.scss', './delete-dialog.scss'],
})
export class DeleteDialog {
  protected readonly data = inject<DeleteDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<DeleteDialog, DeleteDialogResult>);
  private readonly api = inject(WorkItemsApiService);

  protected readonly item = this.data.item;
  protected readonly step = signal<1 | 2>(1);
  protected readonly typed = signal('');
  protected readonly deleting = signal(false);

  protected readonly matches = computed(() => this.typed() === this.item.title);

  goToStep2(): void {
    this.step.set(2);
  }

  keepItem(): void {
    this.ref.close();
  }

  cancelInstead(): void {
    this.ref.close({ cancelledInstead: true });
  }

  async deletePermanently(): Promise<void> {
    if (!this.matches() || this.deleting()) return;
    this.deleting.set(true);
    try {
      await this.api.remove(this.item.work_item_id, { confirm_title: this.typed() });
      this.ref.close({ deleted: true });
    } catch {
      // Interceptor already surfaced the error; keep the dialog open with the input.
    } finally {
      this.deleting.set(false);
    }
  }
}
