import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type IconName =
  | 'open'
  | 'overdue'
  | 'waiting'
  | 'paused'
  | 'done'
  | 'cancelled'
  | 'edit'
  | 'delete'
  | 'mark-done'
  | 'update'
  | 'update-event'
  | 'discovery'
  | 'decision'
  | 'pause-action'
  | 'sidebar-left'
  | 'add'
  | 'back'
  | 'chevron-up'
  | 'chevron-down'
  | 'open-link'
  | 'copy'
  | 'close'
  | 'lightbulb'
  | 'clock'
  | 'search'
  | 'resume'
  | 'settings';

// The owner's freehand icon set (D60, from freehand-icons-bundle, 2026-09-26), drawn
// inline so it needs no network or icon registry. The bundle's fixed colour is
// removed: every stroke and fill is currentColor, so an icon follows its control's
// text colour (muted, ink when selected, red on Delete, light in dark mode).
// Decorative only: the button or row that holds the icon carries the accessible
// name. Size comes from --icon-size on the host (default 18px).
@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // data-icon lets the hover motions (shared/styles/_icon-motion.scss, D68) target
  // one icon; the m-* classes below mark the part of a drawing that moves.
  host: { 'aria-hidden': 'true', '[attr.data-icon]': 'name()' },
  template: `
    <svg viewBox="0 0 24 24" width="100%" height="100%" focusable="false">
      <g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        @switch (name()) {
          @case ('open') {
            <path d="M3.2 9.7c-.1-1.3.1-2.5.2-3.5.1-.8.6-1.3 1.5-1.4 2.1-.2 3.1-.2 4.7-.1l2.1 2c2.5-.1 4.6-.1 6.8.1 1.4.1 1.8 1 1.8 2.6" />
            <path class="m-flap" d="M3.1 10.4c-.7.3-.8.9-.5 1.8l1.7 6.2c.3 1 1 1.4 2 1.4 4.1.1 8.5.2 12.3-.1.9-.1 1.4-.4 1.7-1.3l1.5-6.2c.2-1-.2-1.6-1.2-1.7-6-.3-11.6-.2-17.5-.1Z" />
            <path d="M8.8 15.1c2-.1 4.5-.1 6.4 0" />
          }
          @case ('overdue') {
            <path d="M5.3 4.9c-1.2.1-1.8.8-1.9 2-.2 3.8-.2 8.2.1 11.2.1 1.2.6 1.8 2 1.9 4.4.3 8.9.2 13.2-.1 1.2-.1 1.7-.7 1.8-1.8.3-3.7.2-7.5 0-11.2-.1-1.4-.7-2-2.1-2.1-4.5-.2-9-.1-13.1.1Z" />
            <path d="M7.7 3.1c-.1 1.1-.1 2.3 0 3.3M16.5 3.1c.1 1.2.1 2.2 0 3.3M3.5 9.1c5.6.3 11.2.2 16.8 0" />
            <path d="M12.1 12.4c-.1 1.4-.2 2.5-.1 3.7" />
            <circle cx="12" cy="18" r=".9" fill="currentColor" stroke="none" />
          }
          @case ('waiting') {
            <path d="M5.6 3.2c3.9-.3 8.7-.3 12.8 0M5.7 20.7c4.5-.2 8.9-.1 12.7.1" />
            <path d="M7.1 3.6c-.4 4.2 1.6 5.7 4.6 8.1-3 2-5 4-4.5 8.5M16.8 3.6c.5 4.1-1.5 5.7-4.5 8.1 3.1 2.1 5 4.2 4.5 8.5" />
            <path d="M9 7.5c1.7.2 4.2.2 5.9-.1M9.6 18c1.8-.2 3.6-.3 4.9 0" />
          }
          @case ('paused') {
            <path d="M7 3.7c3-.4 7.4-.5 10.2-.1 2 .2 3 1.2 3.2 3.1.4 3.1.4 7.5 0 10.6-.2 2-1.3 3-3.2 3.2-3 .3-7.1.3-10.3 0-1.9-.2-3.1-1.2-3.3-3.1-.3-3-.3-7.4 0-10.5.3-2 1.4-3 3.4-3.2Z" />
            <path class="m-bars" d="M9.7 8.5c-.2 2.5-.2 4.8-.1 7.2M14.4 8.3c.1 2.8.2 5.2.1 7.4" />
          }
          @case ('done') {
            <path d="M12.4 3c4.2.1 7.9 3.2 8.2 7.6.4 5.3-2.9 9.3-8.1 10.2-4.7.7-9.2-2.8-9.5-7.8C2.7 7.8 6.6 3.2 11.5 3" />
            <path class="m-draw" pathLength="1" d="m7.6 12 3.1 3.1c2-2.1 4-4.4 6.2-6.7" />
          }
          @case ('cancelled') {
            <path d="M12.3 3c4.3.2 7.9 3.3 8.3 7.8.4 5-2.8 9-7.8 9.9-5 .9-9.4-2.8-9.7-7.8C2.8 8.3 6.5 3.4 11.5 3" />
            <path class="m-draw" pathLength="1" d="M8.5 8.4c2.2 2.2 4.7 4.9 7.3 7.5" />
            <path class="m-draw m-draw--second" pathLength="1" d="M15.9 8.3c-2.4 2.2-4.8 4.9-7.5 7.7" />
          }
          @case ('edit') {
            <path d="M18.5 5.4c-.1-1.1-.7-1.7-1.8-1.8-3.5-.3-7.6-.2-11.1 0-1.2.1-1.8.9-1.9 2.2-.2 4.4-.2 8.7.1 12.6.1 1.3.7 1.9 2 2 3.8.2 8.1.2 11.2-.1 1.2-.1 1.7-.7 1.7-1.8" />
            <path d="M7.5 8.4c2.2-.1 4.4-.1 6.6 0M7.4 12c1.8-.2 3.4-.1 4.7.1M7.4 15.5c1.6-.1 2.6-.1 3.8 0" />
            <path class="m-pencil" d="m13.4 17.8.8-3 5.5-5.7c.7-.7 1.6-.7 2.3 0 .7.7.7 1.6 0 2.3l-5.7 5.5-2.9.9ZM18.7 10.1l2.2 2.2" />
          }
          @case ('delete') {
            <path class="m-lid" d="M3.9 7.3c5.4-.3 10.8-.2 16.1.1M9.3 7c-.1-1.2.1-2.9 1.4-3 1.1-.1 2.7-.1 3.7 0 1.1.1 1.2 1.7 1.2 3" />
            <path d="M6.2 8.1c.2 3.7.6 7.7 1 11 .2 1.4.9 1.9 2.2 2 1.8.2 4.3.2 6.2 0 1.2-.1 1.9-.7 2-1.9.5-3.7.8-7.5 1-11" />
            <path d="M10.3 11.4c.1 1.7.1 3.9.2 5.6M14.1 11.4c0 1.9-.2 3.7-.2 5.6" />
          }
          @case ('mark-done') {
            <path d="M5.9 3.7c3.7-.3 8.6-.2 12.2.1 1.4.1 2 .8 2.1 2.1.2 3.5.2 7.7 0 12-.1 1.5-.7 2.2-2.2 2.3-3.9.2-8 .3-12.2 0-1.3-.1-1.9-.8-2-2.2-.2-4.1-.1-7.8 0-12.2.1-1.3.7-2 2.1-2.1Z" />
            <path d="M7.6 8.4c2.1-.1 4.4-.1 6.2 0M7.5 12.2c1.6-.2 3.1-.1 4.2 0" />
            <path class="m-draw" pathLength="1" d="m12.2 16.6 2.3 2.1c1.5-1.6 3-3.5 4.7-5.1" />
          }
          @case ('update') {
            <path d="M19.2 9.1c-1.1-3.3-3.9-5.3-7.3-5.2-3.2 0-5.8 1.9-7.1 4.6" />
            <path d="m4.6 4.9-.2 4.5 4.4-.4" />
            <path d="M4.8 14.9c1 3.3 3.9 5.3 7.4 5.2 3.2 0 5.8-1.9 7-4.6" />
            <path d="m19.5 19.1.2-4.5-4.4.4" />
          }
          @case ('update-event') {
            <!-- Drawn for this app after the Streamline "arrow reload horizontal" idea (owner's request, D61). -->
            <path d="M3.4 11.2c-.1-1.3-.1-2.6.1-3.6.2-1.1.9-1.7 2.1-1.8 3.6-.2 7.9-.2 12.6-.1" />
            <path d="M15.3 3.2c1.2 1 2.4 1.9 3.5 2.7-1.1.8-2.3 1.7-3.4 2.7" />
            <path d="M20.6 12.8c.1 1.3.1 2.6-.1 3.6-.2 1.1-.9 1.7-2.1 1.8-3.6.2-7.9.2-12.6.1" />
            <path d="M8.7 20.8c-1.2-1-2.4-1.9-3.5-2.7 1.1-.8 2.3-1.7 3.4-2.7" />
          }
          @case ('discovery') {
            <path d="M10.2 3.7c3.6-.1 6.6 2.6 6.8 6.3.2 3.8-2.4 6.7-6.2 7-3.7.3-6.8-2.4-7-6.2-.2-3.8 2.4-6.8 6.4-7.1Z" />
            <path d="M15.7 15.6c1.6 1.5 3 3 4.6 4.7" />
          }
          @case ('decision') {
            <g stroke-width="1.65">
              <path d="M8.1 3.4c2.7-.1 4.7 2 4.8 4.6.1 2.7-1.9 4.8-4.6 4.9-2.7.1-4.7-1.9-4.8-4.6-.1-2.6 1.9-4.8 4.6-4.9Z" />
              <path d="M16.1 11.8c2.7-.1 4.7 1.9 4.8 4.6.1 2.7-1.9 4.8-4.6 4.9-2.6.1-4.8-1.9-4.8-4.6-.1-2.7 1.9-4.8 4.6-4.9Z" />
              <path d="M12.9 8.1c2.6 0 5.2 0 7.4.1M3.5 16.6c2.5-.1 5.1-.1 7.9 0" />
              <path d="M6.8 6.8c.9.8 1.9 1.8 2.9 2.9M9.7 6.8c-1 1-1.9 2-2.9 2.9" />
              <path d="m14.1 16.6 1.5 1.5 3-3.2" />
            </g>
          }
          @case ('pause-action') {
            <path d="M12.3 3.1c4.5.1 8.2 3.7 8.3 8.6.2 5.1-3.1 8.9-8.2 9.1-5 .2-9-3.5-9.1-8.6-.1-5.1 3.5-8.9 8.3-9.1" />
            <path d="M9.4 8.6c-.1 2.4-.1 4.6 0 7M14.6 8.4c.1 2.5.1 4.8 0 7.2" />
          }
          @case ('sidebar-left') {
            <path d="M4.7 3.4c4.7-.3 9.9-.3 14.5 0 1.3.1 1.8.8 1.9 2.1.2 4 .2 8.9 0 12.8-.1 1.5-.7 2.2-2.2 2.3-4.5.2-9.2.2-14.1 0-1.4-.1-2.1-.8-2.2-2.3-.2-4.1-.1-8.5 0-12.7.1-1.4.8-2.1 2.1-2.2Z" />
            <path d="M9.3 3.4c-.2 5.4-.2 11.7 0 17.1" />
            <path d="M5.1 7.8c.8-.1 1.4-.1 2.2 0M5.1 11.4c.8-.1 1.5-.1 2.1 0M5.2 15.1c.7-.1 1.4-.1 2.1 0" />
            <path d="M12.5 8.2c1.6-.1 3.4-.1 5.2 0" />
          }
          @case ('add') {
            <path d="M5 12.1c4.8-.2 9.4-.2 14-.1" />
            <path d="M12.1 5c-.2 4.7-.2 9.6 0 14" />
          }
          @case ('back') {
            <path d="M20.5 12.1c-4.8-.2-10.9-.2-16.8.1" />
            <path d="M9.1 6.9c-1.9 1.7-3.6 3.4-5.4 5.3 1.8 1.8 3.7 3.5 5.5 5" />
          }
          @case ('chevron-up') {
            <path d="M7 14.6c1.7-1.8 3.3-3.5 5.1-5.2 1.7 1.7 3.3 3.4 4.9 5.2" />
          }
          @case ('chevron-down') {
            <path d="M7 9.4c1.7 1.8 3.3 3.5 5.1 5.2 1.7-1.7 3.3-3.4 4.9-5.2" />
          }
          @case ('open-link') {
            <path d="M17.4 13.2c.1 1.8.1 3.7 0 5.2-.1 1.3-.7 1.9-2 2-3.4.2-6.9.2-10.1 0-1.3-.1-1.9-.7-2-2-.2-3.4-.2-6.9 0-10.3.1-1.3.8-1.9 2.1-2 1.7-.1 3.5-.1 5.1 0" />
            <g class="m-arrow">
              <path d="M10.6 13.6c2.8-2.8 5.4-5.4 8.9-8.8" />
              <path d="M14.8 4.8c1.6-.1 3.3-.1 4.8 0 .1 1.5.1 3.2 0 4.8" />
            </g>
          }
          @case ('copy') {
            <path class="m-back-sheet" d="M7.8 16.6H5c-1.2 0-1.8-.6-1.9-1.9-.2-3-.2-6.2 0-9.3.1-1.2.7-1.8 1.9-1.9 3-.2 6-.2 9-.1 1.2.1 1.8.7 1.9 1.9v2.4" />
            <path d="M10.1 7.7c2.9-.2 5.9-.2 8.9 0 1.3.1 1.9.8 2 2 .2 3.1.2 6.2 0 9.3-.1 1.3-.7 1.9-2 2-3.1.2-6 .2-8.9 0-1.3-.1-1.9-.8-2-2-.2-3-.2-6.1 0-9.3.1-1.2.7-1.9 2-2Z" />
          }
          @case ('close') {
            <path d="M6.1 6.2c3.9 3.7 7.9 7.7 11.8 11.6" />
            <path d="M17.9 6.2c-3.9 3.8-7.9 7.9-11.8 11.7" />
          }
          @case ('lightbulb') {
            <path d="M11.9 3.1c3.9-.2 6.9 2.8 6.9 6.6 0 2.5-1.1 4.1-2.9 5.8-.7.7-1 1.4-1.1 2.2-1.9.1-3.7.1-5.6 0-.1-.8-.4-1.5-1.1-2.2-1.8-1.7-2.8-3.3-2.8-5.8-.1-3.8 2.8-6.5 6.6-6.6Z" />
            <path d="M9.2 20.1c1.9.1 3.7.1 5.6 0" />
            <path d="M10.2 22c1.2.1 2.4.1 3.6 0" />
          }
          @case ('clock') {
            <path d="M12.3 3.3c4.5.1 8.2 3.7 8.3 8.5.2 5.1-3.2 8.8-8.2 9-5 .2-8.9-3.4-9.1-8.5-.1-5 3.5-8.8 8.3-9" />
            <path d="M12 7.1c-.1 1.7-.1 3.3 0 4.9 1.7 0 3.2 0 4.8.1" />
          }
          @case ('search') {
            <path d="M10.1 5.3c2.9-.1 5.2 2.1 5.4 5.1.1 3-1.9 5.4-4.9 5.5-3 .2-5.4-1.9-5.5-4.9-.2-2.9 1.9-5.4 5-5.7Z" />
            <path d="M14.8 14.8c1.5 1.4 2.8 2.8 4.3 4.4" />
          }
          @case ('resume') {
            <path d="M12.2 3.2c4.6.1 8.3 3.7 8.4 8.6.1 5.1-3.2 8.8-8.3 9-5 .2-9-3.5-9.1-8.5-.1-5.1 3.5-8.9 8.3-9.1" />
            <path d="M9.5 8.6c-.1-.5.4-.8.9-.5l5.3 3.4c.5.3.5.8 0 1.1l-5.3 3.3c-.5.3-1 .1-1-.5.1-2.2.1-4.5.1-6.8Z" />
          }
          @case ('settings') {
            <g class="m-gear">
              <path stroke-width="1.75" transform="translate(0 1)" d="M10.1 2.7c1.2-.2 2.5-.2 3.7 0l.5 2.3c.7.2 1.4.6 1.9 1l2.2-.8c1 .8 1.7 1.8 2 2.9l-1.8 1.7c.2.7.2 1.4.1 2.2l1.9 1.5c-.3 1.3-1 2.5-1.9 3.4l-2.3-.8c-.6.5-1.2.9-2 1.1l-.4 2.4c-1.2.3-2.6.4-3.8.1l-.5-2.3c-.8-.2-1.5-.6-2-1L5.5 17c-.9-.8-1.7-1.8-2-3l1.8-1.5c-.2-.8-.2-1.5-.1-2.2L3.4 8.6c.4-1.2 1-2.2 2-3.1l2.2.7c.6-.5 1.3-.8 2-1.1l.5-2.4Z" />
              <path stroke-width="1.75" d="M15 12.1c-.1 1.8-1.3 3-3.1 3-1.8 0-3.1-1.3-3-3.1.1-1.7 1.3-3 3-3 1.8.1 3.1 1.3 3.1 3.1Z" />
            </g>
          }
        }
      </g>
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      width: var(--icon-size, 18px);
      height: var(--icon-size, 18px);
    }

    /* Material's ".mat-mdc-icon-button svg" rule sizes every svg in an icon button
       to 24px, which beats the width/height attributes above. The flex row squeezed
       the width back to the host's size but not the height, so the drawing was 4px
       too tall and sat 2px low in its button. This selector is more specific. */
    :host > svg {
      width: 100%;
      height: 100%;
    }
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
}
