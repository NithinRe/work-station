import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeService } from './core/services/theme.service';
import { MotionService } from './core/services/motion.service';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet],
  template: `<router-outlet />`,
  styles: [
    `
      :host {
        display: block;
        height: 100%;
      }
    `,
  ],
})
export class App {
  // Injected purely to construct the services (and their constructor effects) at
  // startup, so the saved appearance (D38) and motion (D68) apply before the first paint.
  private readonly theme = inject(ThemeService);
  private readonly motion = inject(MotionService);
}
