import type { WritableSignal } from '@angular/core';
import type { MatDialogRef } from '@angular/material/dialog';

/** How long "✓ Saved" shows before the dialog closes (D68: the owner asked for 1–1.5s). */
export const SAVED_CONFIRMATION_MS = 1200;

export function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Shows "✓ Saved" in the dialog's Save button, then closes with the result.
 *  Esc and backdrop clicks are blocked meanwhile: closing without the result would
 *  leave the screen behind showing the old data even though the save succeeded. */
export async function confirmSavedThenClose<R>(
  ref: MatDialogRef<unknown, R>,
  saved: WritableSignal<boolean>,
  result: R,
): Promise<void> {
  ref.disableClose = true;
  saved.set(true);
  await pause(SAVED_CONFIRMATION_MS);
  ref.close(result);
}
