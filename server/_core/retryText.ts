/** "1 minute", "5 minutes": the wait a rate limit asks for, rounded up to a whole minute. */
export function waitMinutes(retryAfterMs: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterMs / 60000));
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}
