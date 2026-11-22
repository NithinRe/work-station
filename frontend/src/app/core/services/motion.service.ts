import { Injectable, effect, signal } from '@angular/core';
import {
  type MotionSetting,
  readStoredMotion,
  resolveReduceMotion,
  writeStoredMotion,
} from '../utils/motion-storage';

// D68: Motion (Full / Reduce / Match system). Applies instantly by toggling a
// `reduce-motion` class on <html>; styles.scss turns animations and transitions off
// under that class. Mirrors ThemeService (D38).
@Injectable({ providedIn: 'root' })
export class MotionService {
  private readonly media =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  private readonly systemPrefersReduced = signal(this.media?.matches ?? false);
  readonly setting = signal<MotionSetting>(readStoredMotion(this.safeStorage()));

  constructor() {
    this.media?.addEventListener('change', (e) => this.systemPrefersReduced.set(e.matches));

    effect(() => {
      const reduce = resolveReduceMotion(this.setting(), this.systemPrefersReduced());
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('reduce-motion', reduce);
      }
    });
  }

  setMotion(value: MotionSetting): void {
    this.setting.set(value);
    writeStoredMotion(this.safeStorage(), value);
  }

  private safeStorage(): Storage | undefined {
    try {
      return typeof window !== 'undefined' ? window.localStorage : undefined;
    } catch {
      return undefined;
    }
  }
}
