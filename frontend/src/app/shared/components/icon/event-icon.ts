import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { WorkEventType } from '../../../core/models/work-item.model';
import { Icon, type IconName } from './icon';

// One icon per history event type, shared by the Update dialog's "What happened?"
// choices and the history timeline so a type looks the same everywhere (D61).
const EVENT_TYPE_ICONS: Record<WorkEventType, IconName> = {
  Discovery: 'discovery',
  Update: 'update-event',
  Decision: 'decision',
  Pause: 'pause-action',
  Resume: 'resume',
};

@Component({
  selector: 'app-event-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  host: { 'aria-hidden': 'true' },
  template: `
    <app-icon [name]="iconFor(type())" />
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
  `,
})
export class EventIcon {
  readonly type = input.required<WorkEventType>();

  protected iconFor(type: WorkEventType): IconName {
    return EVENT_TYPE_ICONS[type];
  }
}
