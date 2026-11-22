/** The screen-ready text of a failed API call: the server's {"error": "..."} message
 *  (docs/api-contract.md), or a plain "can't reach the server" when there is none. */
export function errorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'error' in err) {
    const inner = (err as { error?: unknown }).error;
    if (inner && typeof inner === 'object' && 'error' in inner && typeof (inner as { error?: unknown }).error === 'string') {
      return (inner as { error: string }).error;
    }
  }
  return 'Could not reach the server. Check that it is running and try again.';
}
