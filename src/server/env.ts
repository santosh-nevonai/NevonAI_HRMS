import 'server-only';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().startsWith('postgres', 'DATABASE_URL must be a PostgreSQL connection URL'),
  AUTH_SECRET: z.string().min(32, 'AUTH_SECRET must be at least 32 characters'),
  JOB_SECRET: z.string().min(24, 'JOB_SECRET must be at least 24 characters').optional(),
  FILE_STORAGE_DIR: z.string().default('storage/uploads'),
});

let cached: z.infer<typeof schema> | null = null;

/** Server-only configuration, validated on first use so a bad .env fails loudly instead of half-working. */
export function serverEnv() {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error('Invalid server environment:\n' + parsed.error.issues.map(i => `  - ${i.path.join('.')}: ${i.message}`).join('\n'));
  }
  if (parsed.data.NODE_ENV === 'production' && /CHANGE_ME/.test(parsed.data.AUTH_SECRET)) {
    throw new Error('AUTH_SECRET still has its placeholder value.');
  }
  cached = parsed.data;
  return cached;
}

export const isProduction = () => process.env.NODE_ENV === 'production';
