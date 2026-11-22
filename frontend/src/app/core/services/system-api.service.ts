import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { SystemInfo } from '../models/system-info.model';

// The Settings page's Data & backups and About sections (D67).
@Injectable({ providedIn: 'root' })
export class SystemApiService {
  private readonly http = inject(HttpClient);

  info(): Promise<SystemInfo> {
    return firstValueFrom(this.http.get<SystemInfo>('/api/system/info'));
  }

  /** Writes a backup now; answers with the refreshed info. The empty JSON body is
   *  required by the server (see backend/app/system.py). */
  backUpNow(): Promise<SystemInfo> {
    return firstValueFrom(this.http.post<SystemInfo>('/api/system/backups', {}));
  }
}
