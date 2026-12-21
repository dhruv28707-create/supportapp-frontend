export function isTransientNetworkError(error: unknown): boolean {
  const candidate = error as { name?: unknown; message?: unknown } | null;
  const name = typeof candidate?.name === 'string' ? candidate.name : '';
  const message = typeof candidate?.message === 'string' ? candidate.message : '';
  return name === 'AbortError' || /network request failed|network error|failed to fetch|abort|timeout/i.test(message);
}
