import { randomUUID } from 'node:crypto';
import { prisma } from '../../config/prisma.js';
import { buildSnippet, htmlToText, sanitizeMessageHtml } from '../../utils/htmlSanitizer.js';

/**
 * Creates a message with its body and attachment rows in one transaction.
 * `attachments` are rows like { filename, contentType, sizeBytes, storageKey }.
 */
export async function insertMessage({ mailboxId, folder, attachments = [], html = '', ...fields }) {
  const cleanHtml = sanitizeMessageHtml(html);
  const text = htmlToText(cleanHtml);
  const id = randomUUID();
  const attachmentBytes = attachments.reduce((sum, file) => sum + file.sizeBytes, 0);
  const recipients = [...(fields.toAddresses ?? []), ...(fields.ccAddresses ?? [])];

  return prisma.emailMessage.create({
    data: {
      id,
      providerMessageId: id,
      mailboxId,
      folder,
      subject: fields.subject ?? '',
      fromName: fields.fromName ?? null,
      fromAddress: fields.fromAddress,
      toAddresses: fields.toAddresses ?? [],
      ccAddresses: fields.ccAddresses ?? [],
      bccAddresses: fields.bccAddresses ?? [],
      recipientsText: recipients.join(' ').toLowerCase(),
      snippet: buildSnippet(text),
      receivedAt: fields.receivedAt ?? new Date(),
      sentAt: fields.sentAt ?? null,
      isRead: fields.isRead ?? false,
      hasAttachments: attachments.length > 0,
      sizeBytes: Buffer.byteLength(cleanHtml) + attachmentBytes,
      senderVerified: fields.senderVerified ?? false,
      deliveryStatus: fields.deliveryStatus ?? 'NONE',
      deliveryDetail: fields.deliveryDetail ?? undefined,
      body: { create: { html: cleanHtml, text } },
      attachments: {
        create: attachments.map((file) => ({
          mailboxId,
          filename: file.filename,
          contentType: file.contentType,
          sizeBytes: file.sizeBytes,
          storageKey: file.storageKey,
        })),
      },
    },
  });
}

/** Recomputes how much storage a mailbox uses (messages plus uploads not yet attached). */
export async function recalculateUsage(mailboxId) {
  const [messages, uploads] = await Promise.all([
    prisma.emailMessage.aggregate({ where: { mailboxId }, _sum: { sizeBytes: true } }),
    prisma.emailAttachment.aggregate({ where: { mailboxId, messageId: null }, _sum: { sizeBytes: true } }),
  ]);
  const used = BigInt((messages._sum.sizeBytes ?? 0) + (uploads._sum.sizeBytes ?? 0));
  await prisma.storageQuota.update({ where: { mailboxId }, data: { usedBytes: used } });
  return used;
}
