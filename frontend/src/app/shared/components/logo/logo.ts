import { ChangeDetectionStrategy, Component } from '@angular/core';

// The app's logo (D62): a serif "w." for Work Station on a rounded tile. The letter is
// the Newsreader "w" (weight 500) converted to an outline, so it looks the same as
// public/favicon.svg without needing the font. The tile takes the text colour and the
// letter the surface colour, so it inverts in dark mode. Decorative: the brand row
// beside it carries the accessible name. Size comes from --logo-size (default 22px).
@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 64 64" width="100%" height="100%" focusable="false">
      <rect class="tile" width="64" height="64" rx="14" />
      <path class="mark" d="M39.83 23.98 36.97 23.13V21.93H44.65V23.13L42.23 23.97L36.57 42.43H33.99L27.37 26.04L28.56 25.82L21.95 42.43H19.36L13.53 24.23L10.65 23.13V21.93H21.08V23.13L18.17 24.08L22.56 38.22L21.46 38.2L27.97 21.57H30.31L36.93 38.17L35.86 38.16Z" />
      <rect class="mark" x="46.85" y="35.93" width="6.5" height="6.5" rx="1.5" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      width: var(--logo-size, 22px);
      height: var(--logo-size, 22px);
    }
    .tile {
      fill: var(--wt-text);
    }
    .mark {
      fill: var(--wt-surface);
    }
  `,
})
export class Logo {}
