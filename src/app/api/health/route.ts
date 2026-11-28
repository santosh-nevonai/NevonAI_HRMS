import { db } from '@/server/db/client';

export const dynamic = 'force-dynamic';

/** GET /api/health — liveness plus a database round-trip. */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ status: 'ok', database: 'up' });
  } catch {
    return Response.json({ status: 'degraded', database: 'down' }, { status: 503 });
  }
}
