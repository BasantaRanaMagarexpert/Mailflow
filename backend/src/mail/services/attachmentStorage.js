import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';

// Attachment files live on local disk, one folder per mailbox. Names on disk are random,
// so nothing the user types ever becomes part of a path.
const root = () => path.resolve(env.STORAGE_DIR, 'attachments');
const fileFor = (storageKey) => {
  const resolved = path.resolve(root(), storageKey);
  if (!resolved.startsWith(root() + path.sep)) throw new Error('Invalid storage key');
  return resolved;
};

export async function saveFile(mailboxId, buffer) {
  const storageKey = `${mailboxId}/${randomUUID()}`;
  const target = fileFor(storageKey);
  await fsp.mkdir(path.dirname(target), { recursive: true });
  await fsp.writeFile(target, buffer, { mode: 0o600 });
  return storageKey;
}

export async function copyFile(storageKey, targetMailboxId) {
  const newKey = `${targetMailboxId}/${randomUUID()}`;
  const target = fileFor(newKey);
  await fsp.mkdir(path.dirname(target), { recursive: true });
  await fsp.copyFile(fileFor(storageKey), target);
  return newKey;
}

export const openFile = (storageKey) => fs.createReadStream(fileFor(storageKey));

export async function removeFiles(storageKeys) {
  await Promise.all(
    storageKeys.filter(Boolean).map((key) => fsp.rm(fileFor(key), { force: true }).catch(() => {})),
  );
}

// Executable and script types are refused. Everything else is only ever served as a download.
const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.com', '.scr', '.msi', '.dll', '.js', '.jse', '.vbs', '.vbe', '.wsf',
  '.ps1', '.jar', '.lnk', '.reg', '.sh', '.apk', '.app', '.pif', '.cpl', '.hta',
]);

const TYPES = {
  '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.txt': 'text/plain', '.csv': 'text/csv',
  '.doc': 'application/msword', '.xls': 'application/vnd.ms-excel', '.ppt': 'application/vnd.ms-powerpoint',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.zip': 'application/zip', '.json': 'application/json', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4',
};

export function cleanFilename(name) {
  const base = path.basename(String(name ?? '').replace(/\\/g, '/'));
  const cleaned = base.replace(/[^\p{L}\p{N}._ ()-]/gu, '_').replace(/^\.+/, '').trim().slice(0, 150);
  return cleaned || 'attachment';
}

export const isBlockedFile = (filename) => BLOCKED_EXTENSIONS.has(path.extname(filename).toLowerCase());
// The content type comes from the extension, never from what the browser claims.
export const contentTypeFor = (filename) => TYPES[path.extname(filename).toLowerCase()] ?? 'application/octet-stream';
