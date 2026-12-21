import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/appError.js';
import { cleanFilename, contentTypeFor, copyFile, isBlockedFile, openFile, removeFiles, saveFile } from './attachmentStorage.js';
import { getMailProvider } from './mailProviderFactory.js';
import { toAttachmentDto } from './mailService.js';
import { recalculateUsage } from './messageStore.js';

const MAX_PER_MESSAGE = 10;

export async function uploadAttachment(mailbox, file) {
  if (!file) throw new AppError(400, 'NO_FILE', 'Choose a file to attach.');
  const filename = cleanFilename(file.originalname);
  if (isBlockedFile(filename)) {
    throw new AppError(400, 'FILE_TYPE_BLOCKED', `${filename} cannot be attached. Executable and script files are not allowed.`);
  }
  const quota = await prisma.storageQuota.findUnique({ where: { mailboxId: mailbox.id } });
  if (quota && quota.usedBytes + BigInt(file.size) > quota.quotaBytes) {
    throw new AppError(413, 'MAILBOX_FULL', 'Your mailbox does not have room for this file.');
  }
  const pending = await prisma.emailAttachment.count({ where: { mailboxId: mailbox.id, messageId: null } });
  if (pending >= MAX_PER_MESSAGE * 3) throw new AppError(400, 'TOO_MANY_UPLOADS', 'Too many unsent attachments. Send or discard your drafts first.');

  const storageKey = await saveFile(mailbox.id, file.buffer);
  const row = await prisma.emailAttachment.create({
    data: { mailboxId: mailbox.id, filename, contentType: contentTypeFor(filename), sizeBytes: file.size, storageKey },
  });
  await recalculateUsage(mailbox.id);
  return toAttachmentDto(row);
}

export async function removePendingAttachment(mailbox, id) {
  const row = await prisma.emailAttachment.findFirst({ where: { id, mailboxId: mailbox.id, messageId: null } });
  if (!row) return;
  await prisma.emailAttachment.delete({ where: { id } });
  await removeFiles([row.storageKey]);
  await recalculateUsage(mailbox.id);
}

/** Forwarding: duplicates existing attachments as new unsent uploads. */
export async function copyAttachments(mailbox, ids) {
  const rows = await prisma.emailAttachment.findMany({ where: { id: { in: ids }, mailboxId: mailbox.id, storageKey: { not: null } } });
  const copies = [];
  for (const row of rows) {
    const storageKey = await copyFile(row.storageKey, mailbox.id);
    copies.push(
      await prisma.emailAttachment.create({
        data: { mailboxId: mailbox.id, filename: row.filename, contentType: row.contentType, sizeBytes: row.sizeBytes, storageKey },
      }),
    );
  }
  await recalculateUsage(mailbox.id);
  return copies.map(toAttachmentDto);
}

export async function getAttachmentDownload(mailbox, id) {
  const row = await prisma.emailAttachment.findFirst({ where: { id, mailboxId: mailbox.id } });
  if (!row) throw new AppError(404, 'ATTACHMENT_NOT_FOUND', 'That attachment no longer exists.');
  const stream = row.storageKey ? openFile(row.storageKey) : await getMailProvider().fetchRemoteAttachment(row);
  return { stream, filename: row.filename, sizeBytes: row.sizeBytes };
}

/** Housekeeping: uploads never attached to a message are removed after a day. */
export async function purgeStaleUploads() {
  const stale = await prisma.emailAttachment.findMany({
    where: { messageId: null, createdAt: { lt: new Date(Date.now() - 24 * 3_600_000) } },
  });
  if (stale.length === 0) return 0;
  await prisma.emailAttachment.deleteMany({ where: { id: { in: stale.map((row) => row.id) } } });
  await removeFiles(stale.map((row) => row.storageKey));
  const mailboxes = [...new Set(stale.map((row) => row.mailboxId))];
  await Promise.all(mailboxes.map((id) => recalculateUsage(id)));
  return stale.length;
}

export const attachmentLimits = {
  maxFileBytes: env.MAX_ATTACHMENT_MB * 1024 * 1024,
  maxFilesPerMessage: MAX_PER_MESSAGE,
};
