import { ChangeDetectionStrategy, Component, input } from '@angular/core';

// D68: the label inside a Save button. Once the save succeeds it swaps to a
// drawn check and "Saved" for SAVED_CONFIRMATION_MS, then the dialog closes.
// Both labels sit in the same grid cell, so the button keeps its width and the
// footer doesn't shift when the text changes.
@Component({
  selector: 'app-save-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="label" [class.label--hidden]="saved()"><ng-content /></span>
    @if (saved()) {
      <span class="saved" role="status">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            class="check"
            pathLength="1"
            d="m5.5 12.5 4.2 4.1c2.9-3.1 5.8-6.2 8.8-9.2"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        Saved
      </span>
    }
  `,
  styles: `
    :host {
      display: inline-grid;
    }

    .label,
    .saved {
      grid-area: 1 / 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }

    .label--hidden {
      visibility: hidden;
    }

    svg {
      width: 18px;
      height: 18px;
    }

    .saved {
      animation: saved-in 160ms ease-out both;
    }

    .check {
      stroke-dasharray: 1;
      animation: check-draw 320ms cubic-bezier(0.2, 0, 0, 1) 80ms both;
    }

    @keyframes saved-in {
      from {
        opacity: 0;
        transform: scale(0.96);
      }
    }

    @keyframes check-draw {
      from {
        stroke-dashoffset: 1;
      }
      to {
        stroke-dashoffset: 0;
      }
    }
  `,
})
export class SaveLabel {
  readonly saved = input(false);
}
