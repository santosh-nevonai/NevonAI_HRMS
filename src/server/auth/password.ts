import { hash, verify } from '@node-rs/argon2';
import { MIN_PASSWORD_LENGTH } from '../../constants/auth';

// Argon2id with OWASP-recommended parameters (19 MiB memory, 2 iterations).
export const ARGON2_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (password: string) => hash(password, ARGON2_OPTIONS);

export async function verifyPassword(passwordHash: string | null, password: string) {
  if (!passwordHash) return false;
  try { return await verify(passwordHash, password); } catch { return false; }
}

/** Returns what a new password is missing, or an empty list when it's acceptable. */
export function passwordProblems(password: string): string[] {
  const problems: string[] = [];
  if (password.length < MIN_PASSWORD_LENGTH) problems.push(`at least ${MIN_PASSWORD_LENGTH} characters`);
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) problems.push('both letters and numbers');
  return problems;
}
