import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { WorkItemStatus } from '../../../core/models/work-item.model';

@Component({
  selector: 'app-status-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="tag" [class]="'tag--' + status().toLowerCase()">{{ status() }}</span>`,
  styleUrl: './status-tag.scss',
})
export class StatusTag {
  readonly status = input.required<WorkItemStatus>();
}
