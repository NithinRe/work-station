import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, tap, throwError } from 'rxjs';
import { ServerStatusService } from '../services/server-status.service';

// One HTTP interceptor for every API call: shows the API's plain-English `error` text
// in a snackbar (docs/api-contract.md error convention), and flips the "server
// unreachable" banner on a network-level failure (status 0). It still rethrows so
// callers (dialogs) can catch the failure and keep the user's input on screen.
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const snackBar = inject(MatSnackBar);
  const serverStatus = inject(ServerStatusService);

  return next(req).pipe(
    tap(() => serverStatus.markReachable()),
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse) {
        if (err.status === 0) {
          serverStatus.markUnreachable();
        } else {
          serverStatus.markReachable();
          const message = extractMessage(err);
          snackBar.open(message, 'Dismiss', { duration: 6000 });
        }
      }
      return throwError(() => err);
    }),
  );
};

function extractMessage(err: HttpErrorResponse): string {
  const body = err.error as { error?: unknown } | null;
  if (body && typeof body.error === 'string' && body.error.trim()) {
    return body.error;
  }
  return `Something went wrong (${err.status}). Please try again.`;
}
