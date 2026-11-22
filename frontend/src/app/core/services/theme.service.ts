import { Injectable, effect, signal } from '@angular/core';
import {
  type AppearanceSetting,
  readStoredAppearance,
  resolveIsDark,
  writeStoredAppearance,
} from '../utils/theme-storage';

// D38: appearance (Light / Dark / Match system) lives only in localStorage; applies
// instantly by toggling a `dark` class on <html>, matching styles.scss's `:root.dark`
// token overrides.
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly media =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;

  private readonly systemPrefersDark = signal(this.media?.matches ?? false);
  readonly setting = signal<AppearanceSetting>(this.readInitial());
  readonly isDark = signal(resolveIsDark(this.setting(), this.systemPrefersDark()));

  constructor() {
    this.media?.addEventListener('change', (e) => this.systemPrefersDark.set(e.matches));

    effect(() => {
      const dark = resolveIsDark(this.setting(), this.systemPrefersDark());
      this.isDark.set(dark);
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', dark);
      }
    });
  }

  setAppearance(value: AppearanceSetting): void {
    this.setting.set(value);
    writeStoredAppearance(this.safeStorage(), value);
  }

  private readInitial(): AppearanceSetting {
    return readStoredAppearance(this.safeStorage());
  }

  private safeStorage(): Storage | undefined {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  }
}
