import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { AuthContext } from '../auth/permissions';
import { can, scopeOf } from '../auth/permissions';
import { db } from '../db/client';
import { serverEnv } from '../env';
import { badRequest, notFound } from '../http';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED: Record<string, string> = {
  'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};
export const FILE_PURPOSES = ['employee-document', 'claim-receipt', 'profile-photo', 'other'] as const;
export type FilePurpose = (typeof FILE_PURPOSES)[number];

/** Checks the first bytes so a renamed executable can't pose as a PDF or image. */
function matchesSignature(mime: string, bytes: Buffer) {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  switch (mime) {
    case 'application/pdf': return starts(0x25, 0x50, 0x44, 0x46);
    case 'image/png': return starts(0x89, 0x50, 0x4e, 0x47);
    case 'image/jpeg': return starts(0xff, 0xd8, 0xff);
    case 'image/webp': return starts(0x52, 0x49, 0x46, 0x46) && bytes.subarray(8, 12).toString() === 'WEBP';
    default: return starts(0x50, 0x4b, 0x03, 0x04); // docx is a zip
  }
}

// Storage lives outside the app bundle and is chosen at runtime, so keep the bundler from tracing it.
const storageRoot = () => path.resolve(/*turbopackIgnore: true*/ process.cwd(), serverEnv().FILE_STORAGE_DIR);

export const fileService = {
  async save(file: File, ownerUserId: string, purpose: FilePurpose) {
    if (!(file.type in ALLOWED)) throw badRequest('Upload a PDF, PNG, JPEG, WebP or Word (.docx) file.');
    if (file.size === 0) throw badRequest('The file is empty.');
    if (file.size > MAX_FILE_BYTES) throw badRequest('Files must be 10 MB or smaller.');
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!matchesSignature(file.type, bytes)) throw badRequest('The file contents don’t match its type.');
    const now = new Date();
    const storageKey = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}.${ALLOWED[file.type]}`;
    const target = path.join(/*turbopackIgnore: true*/ storageRoot(), storageKey);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, bytes, { flag: 'wx' });
    return db.fileObject.create({
      data: {
        ownerUserId, purpose, storageKey, mimeType: file.type, sizeBytes: file.size,
        originalName: path.basename(file.name).replace(/[^\w.\- ()]/g, '_').slice(0, 255) || 'upload',
        sha256: createHash('sha256').update(bytes).digest('hex'),
      },
      select: { id: true, originalName: true, mimeType: true, sizeBytes: true, purpose: true, createdAt: true },
    });
  },

  /** Owner, org-wide HR, or payroll (for claim receipts) may download. Others get 404. */
  async read(id: string, auth: AuthContext) {
    const file = await db.fileObject.findUnique({ where: { id } });
    const allowed = file && (
      file.ownerUserId === auth.userId
      || (can(auth, 'employees', 'view') && scopeOf(auth, 'employees') === 'Organization')
      || (file.purpose === 'claim-receipt' && can(auth, 'payroll', 'view'))
    );
    if (!file || !allowed) throw notFound('File');
    const bytes = await readFile(path.join(/*turbopackIgnore: true*/ storageRoot(), file.storageKey));
    return { file, bytes };
  },
};
