import 'server-only';
import type { z } from 'zod';

/** An error with an HTTP status; route() turns it into a JSON error response. */
export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export const badRequest = (message: string, details?: unknown) => new HttpError(400, 'BAD_REQUEST', message, details);
export const unauthorized = (message = 'Please sign in to continue.') => new HttpError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'You don’t have permission to do that.') => new HttpError(403, 'FORBIDDEN', message);
export const notFound = (what = 'Record') => new HttpError(404, 'NOT_FOUND', `${what} not found.`);
export const conflict = (message: string) => new HttpError(409, 'CONFLICT', message);
export const unprocessable = (message: string, details?: unknown) => new HttpError(422, 'UNPROCESSABLE', message, details);
export const tooManyRequests = (retryAfterSeconds: number) => new HttpError(429, 'RATE_LIMITED', `Too many attempts. Try again in ${Math.ceil(retryAfterSeconds / 60)} minute(s).`, { retryAfterSeconds });

export const json = (data: unknown, init?: ResponseInit) => Response.json(data, init);
export const noContent = () => new Response(null, { status: 204 });

type Handler<C> = (request: Request, context: C) => Promise<Response>;

/** Wraps a route handler: maps HttpError to its status, and anything unexpected to a logged 500. */
export function route<C = unknown>(handler: Handler<C>): Handler<C> {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      if (error instanceof HttpError) {
        const headers = error.status === 429 && typeof (error.details as { retryAfterSeconds?: number })?.retryAfterSeconds === 'number'
          ? { 'Retry-After': String((error.details as { retryAfterSeconds: number }).retryAfterSeconds) } : undefined;
        return json({ error: { code: error.code, message: error.message, details: error.details } }, { status: error.status, headers });
      }
      console.error(`[api] ${request.method} ${new URL(request.url).pathname} failed`, error);
      return json({ error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' } }, { status: 500 });
    }
  };
}

function issues(error: z.ZodError) {
  return error.issues.map(i => ({ path: i.path.join('.'), message: i.message }));
}

/** Parses and validates a JSON body. */
export async function readJson<S extends z.ZodType>(request: Request, schema: S): Promise<z.infer<S>> {
  let body: unknown;
  try { body = await request.json(); } catch { throw badRequest('Request body must be valid JSON.'); }
  const result = schema.safeParse(body);
  if (!result.success) throw badRequest('Some fields are invalid.', issues(result.error));
  return result.data;
}

/** Parses and validates query-string parameters. */
export function readQuery<S extends z.ZodType>(request: Request, schema: S): z.infer<S> {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const result = schema.safeParse(params);
  if (!result.success) throw badRequest('Some query parameters are invalid.', issues(result.error));
  return result.data;
}

/** Client IP for audit and rate limiting (first X-Forwarded-For hop when behind a proxy). */
export function clientIp(request: Request) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'local';
}

export type IdParams = { params: Promise<{ id: string }> };
