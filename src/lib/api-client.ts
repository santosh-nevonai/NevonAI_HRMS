/** Browser-side fetch wrapper for our own /api routes: JSON in, JSON out, readable errors. */
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(path, {
    method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
    headers: init.body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: 'no-store',
    credentials: 'same-origin',
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (data as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
    throw new ApiError(response.status, error?.code ?? 'ERROR', error?.message ?? 'Something went wrong. Please try again.', error?.details);
  }
  return data as T;
}

/** First field-level validation message, if the API returned any. */
export function firstIssue(error: unknown) {
  if (!(error instanceof ApiError) || !Array.isArray(error.details)) return null;
  return (error.details[0] as { message?: string } | undefined)?.message ?? null;
}

/** A message to show for a failed call: the first field issue, else the API's message, else a network hint. */
export function errorMessage(error: unknown) {
  return firstIssue(error) ?? (error instanceof ApiError ? error.message : 'Could not reach the server. Try again.');
}
