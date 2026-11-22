import { Injectable, signal } from '@angular/core';

// Drives the "server unreachable" banner (task requirement: a banner in addition to
// the per-request snackbar, since one dropped connection usually explains many
// failed requests at once).
@Injectable({ providedIn: 'root' })
export class ServerStatusService {
  private readonly _unreachable = signal(false);
  readonly unreachable = this._unreachable.asReadonly();

  markUnreachable(): void {
    this._unreachable.set(true);
  }

  markReachable(): void {
    this._unreachable.set(false);
  }
}
