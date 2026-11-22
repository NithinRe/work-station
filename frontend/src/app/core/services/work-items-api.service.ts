import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import type {
  CancelRequest,
  CreateArtifactRequest,
  CreateWorkItemRequest,
  DeleteRequest,
  DoneRequest,
  EditArtifactRequest,
  EditEventRequest,
  EditWorkItemRequest,
  ReopenRequest,
  UpdateEventRequest,
  WorkEvent,
  WorkItem,
  WorkItemDetail,
  Artifact,
} from '../models/work-item.model';

// Thin, typed wrapper over docs/api-contract.md. No business logic here — that lives
// in the store and the pure utils, so it can be unit tested without HTTP.
@Injectable({ providedIn: 'root' })
export class WorkItemsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api';

  list(): Promise<WorkItem[]> {
    return this.firstValue(this.http.get<WorkItem[]>(`${this.base}/work-items`));
  }

  get(id: string): Promise<WorkItemDetail> {
    return this.firstValue(this.http.get<WorkItemDetail>(`${this.base}/work-items/${id}`));
  }

  create(body: CreateWorkItemRequest): Promise<WorkItem> {
    return this.firstValue(this.http.post<WorkItem>(`${this.base}/work-items`, body));
  }

  edit(id: string, body: EditWorkItemRequest): Promise<WorkItem> {
    return this.firstValue(this.http.patch<WorkItem>(`${this.base}/work-items/${id}`, body));
  }

  addUpdate(id: string, body: UpdateEventRequest): Promise<WorkItem> {
    return this.firstValue(this.http.post<WorkItem>(`${this.base}/work-items/${id}/updates`, body));
  }

  markDone(id: string, body: DoneRequest): Promise<WorkItem> {
    return this.firstValue(this.http.post<WorkItem>(`${this.base}/work-items/${id}/done`, body));
  }

  cancel(id: string, body: CancelRequest): Promise<WorkItem> {
    return this.firstValue(this.http.post<WorkItem>(`${this.base}/work-items/${id}/cancel`, body));
  }

  reopen(id: string, body: ReopenRequest): Promise<WorkItem> {
    return this.firstValue(this.http.post<WorkItem>(`${this.base}/work-items/${id}/reopen`, body));
  }

  remove(id: string, body: DeleteRequest): Promise<void> {
    return this.firstValue(this.http.delete<void>(`${this.base}/work-items/${id}`, { body }));
  }

  editEvent(id: string, body: EditEventRequest): Promise<WorkEvent> {
    return this.firstValue(this.http.patch<WorkEvent>(`${this.base}/events/${id}`, body));
  }

  addArtifact(workItemId: string, body: CreateArtifactRequest): Promise<Artifact> {
    return this.firstValue(this.http.post<Artifact>(`${this.base}/work-items/${workItemId}/artifacts`, body));
  }

  editArtifact(id: string, body: EditArtifactRequest): Promise<Artifact> {
    return this.firstValue(this.http.patch<Artifact>(`${this.base}/artifacts/${id}`, body));
  }

  removeArtifact(id: string): Promise<void> {
    return this.firstValue(this.http.delete<void>(`${this.base}/artifacts/${id}`));
  }

  private firstValue<T>(obs: Observable<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      obs.subscribe({ next: resolve, error: reject });
    });
  }
}
