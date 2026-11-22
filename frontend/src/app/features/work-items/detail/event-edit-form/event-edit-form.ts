import { ChangeDetectionStrategy, Component, EventEmitter, OnInit, Output, computed, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import type { WorkEvent } from '../../../../core/models/work-item.model';
import { localDateTimeToUtcIso, utcIsoToLocalParts } from '../../../../core/utils/event-time';
import { SaveLabel } from '../../../../shared/components/save-label/save-label';

export interface EventEditSave {
  summary: string;
  reason: string;
  gitCommit: string;
  /** UTC ISO 8601 with a "Z" suffix, or null if the date/time fields didn't parse
   *  (the caller then leaves event_at out of the request rather than send a bad
   *  value). */
  eventAt: string | null;
}

// Inline "edit a history entry" form (D17: summary, reason, git commit and date are
// editable; type and item are locked). Lives inline in the timeline rather than a
// dialog since it's a small, low-stakes edit of one already-visible row.
@Component({
  selector: 'app-event-edit-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, SaveLabel],
  templateUrl: './event-edit-form.html',
  styleUrls: ['../../../../shared/styles/form.scss', './event-edit-form.scss'],
})
export class EventEditForm implements OnInit {
  readonly event = input.required<WorkEvent>();
  /** Set by the detail page for the moment "✓ Saved" shows (D68). */
  readonly saved = input(false);
  @Output() readonly save = new EventEmitter<EventEditSave>();
  @Output() readonly cancel = new EventEmitter<void>();

  protected summary = '';
  protected reason = '';
  protected gitCommit = '';
  protected eventDate = '';
  protected eventTime = '';
  protected readonly dateError = signal(false);

  /** Labels point at their inputs by id; one prefix per history entry keeps the ids
   *  unique on the page. */
  protected readonly idPrefix = computed(() => `event-${this.event().event_id}`);

  ngOnInit(): void {
    const e = this.event();
    this.summary = e.summary;
    this.reason = e.reason ?? '';
    this.gitCommit = e.git_commit ?? '';
    const parts = utcIsoToLocalParts(e.event_at);
    this.eventDate = parts.date;
    this.eventTime = parts.time;
  }

  submit(): void {
    if (!this.summary.trim() || this.saved()) return;
    const eventAt = localDateTimeToUtcIso(this.eventDate, this.eventTime);
    if (!eventAt) {
      this.dateError.set(true);
      return;
    }
    this.dateError.set(false);
    this.save.emit({ summary: this.summary, reason: this.reason, gitCommit: this.gitCommit, eventAt });
  }
}
