import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { Clipboard } from '@angular/cdk/clipboard';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ThemeService } from '../../core/services/theme.service';
import { MotionService } from '../../core/services/motion.service';
import type { MotionSetting } from '../../core/utils/motion-storage';
import { SystemApiService } from '../../core/services/system-api.service';
import type { SystemInfo } from '../../core/models/system-info.model';
import type { AppearanceSetting } from '../../core/utils/theme-storage';
import { errorMessage } from '../../core/utils/error-message';
import { utcIsoToLocalParts } from '../../core/utils/event-time';
import { Icon } from '../../shared/components/icon/icon';
import { ShortcutList } from '../../shared/components/shortcut-list/shortcut-list';

interface AppearanceOption {
  value: AppearanceSetting;
  label: string;
}

const OPTIONS: AppearanceOption[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Match system' },
];

interface MotionOption {
  value: MotionSetting;
  label: string;
  hint: string;
}

const MOTION_OPTIONS: MotionOption[] = [
  { value: 'full', label: 'Full motion', hint: 'Icons, the sidebar and dialogs animate.' },
  { value: 'reduce', label: 'Reduce motion', hint: 'Everything changes instantly, with no animation.' },
  { value: 'system', label: 'Match system', hint: "Follows macOS's Reduce motion setting." },
];

// Why a backup was taken, from its file name (backend/app/backups.py).
const BACKUP_REASONS: Record<string, string> = {
  startup: 'app started',
  daily: 'daily',
  'pre-migration': 'before a database update',
  manual: 'manual',
};

@Component({
  selector: 'app-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ShortcutList],
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
})
export class Settings implements OnInit {
  protected readonly theme = inject(ThemeService);
  private readonly systemApi = inject(SystemApiService);
  private readonly clipboard = inject(Clipboard);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly motion = inject(MotionService);
  protected readonly options = OPTIONS;
  protected readonly motionOptions = MOTION_OPTIONS;
  // The page's own address, so it is right whatever port the app runs on.
  protected readonly address = window.location.origin;

  protected readonly info = signal<SystemInfo | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly backingUp = signal(false);
  protected readonly backupError = signal<string | null>(null);

  ngOnInit(): void {
    void this.loadInfo();
  }

  choose(value: AppearanceSetting): void {
    this.theme.setAppearance(value);
  }

  protected chooseMotion(value: MotionSetting): void {
    this.motion.setMotion(value);
  }

  protected async loadInfo(): Promise<void> {
    this.loadError.set(null);
    try {
      this.info.set(await this.systemApi.info());
    } catch (err) {
      this.loadError.set(errorMessage(err));
    }
  }

  protected async backUpNow(): Promise<void> {
    this.backingUp.set(true);
    this.backupError.set(null);
    try {
      this.info.set(await this.systemApi.backUpNow());
      this.snackBar.open('Backup saved.', undefined, { duration: 2500 });
    } catch (err) {
      this.backupError.set(errorMessage(err));
    } finally {
      this.backingUp.set(false);
    }
  }

  protected copyPath(path: string): void {
    this.clipboard.copy(path);
    this.snackBar.open('Path copied.', undefined, { duration: 2500 });
  }

  protected backupTime(iso: string): string {
    const { date, time } = utcIsoToLocalParts(iso);
    return `${date} ${time}`;
  }

  protected backupReason(label: string): string {
    return BACKUP_REASONS[label] ?? label;
  }
}
