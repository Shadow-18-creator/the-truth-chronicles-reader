/**
 * Extracts a human-readable message from an unknown error value.
 * Falls back to `fallback` when the thrown value is not an `Error` instance.
 */
export function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}
