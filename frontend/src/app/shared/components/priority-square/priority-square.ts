import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { Priority } from '../../../core/models/work-item.model';

@Component({
  selector: 'app-priority-square',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="square" [class]="'square--p' + priority()" [class.square--dim]="dim()">{{ priority() }}</span>`,
  styleUrl: './priority-square.scss',
})
export class PrioritySquare {
  readonly priority = input.required<Priority>();
  /** True for Paused rows in the list (D44: dimmed). */
  readonly dim = input(false);
}
