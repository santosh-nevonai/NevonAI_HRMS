/**
 * Typed access to environment variables. Only NEXT_PUBLIC_* values reach the browser.
 * Server-only secrets (database URL, auth secrets) will be added here when the backend phase starts.
 */
function read(name: string, value: string | undefined, fallback: string) {
  const resolved = value?.trim() || fallback;
  if (!resolved) throw new Error(`Missing environment variable ${name}`);
  return resolved;
}

export const env = {
  appName: read('NEXT_PUBLIC_APP_NAME', process.env.NEXT_PUBLIC_APP_NAME, 'NevonAI HRMS'),
  appUrl: read('NEXT_PUBLIC_APP_URL', process.env.NEXT_PUBLIC_APP_URL, 'http://localhost:3000'),
};
