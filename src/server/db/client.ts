import 'server-only';
import { PrismaPg } from '@prisma/adapter-pg';
import { serverEnv } from '../env';
import { PrismaClient } from './generated/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: serverEnv().DATABASE_URL }) });
}

/** One client per process (reused across hot reloads in development). */
export const db = globalForPrisma.prisma ?? createClient();
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db;

export type Db = typeof db;
export { Prisma } from './generated/client';
