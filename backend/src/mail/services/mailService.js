import { randomUUID } from 'node:crypto';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/appError.js';
import { buildSnippet, htmlToText, sanitizeMessageHtml, textToHtml } from '../../utils/htmlSanitizer.js';
import { removeFiles } from './attachmentStorage.js';
import { getMailProvider } from './mailProviderFactory.js';
import { recalculateUsage } from './messageStore.js';

const HIDDEN_FROM_ALL_MAIL = ['TRASH', 'SPAM'];
const MAX_MESSAGE_BYTES = env.MAX_MESSAGE_MB * 1024 * 1024;

// ---------- DTOs ----------

const toLabelDto = (link) => ({ id: link.label.id, name: link.label.name, color: link.label.color });
export const toAttachmentDto = (file) => ({
  id: file.id,
  filename: file.filename,
  contentType: file.contentType,
  sizeBytes: file.sizeBytes,
});

export const toListItem = (message) => ({
  id: message.id,
  folder: message.folder,
  fromName: message.fromName,
  fromAddress: message.fromAddress,
  toAddresses: message.toAddresses,
  subject: message.subject,
  snippet: message.snippet,
  receivedAt: message.receivedAt,
  isRead: message.isRead,
  isStarred: message.isStarred,
  hasAttachments: message.hasAttachments,
  senderVerified: message.senderVerified,
  deliveryStatus: message.deliveryStatus,
  labels: (message.labels ?? []).map(toLabelDto),
});

const LIST_INCLUDE = { labels: { include: { label: true } } };
const DETAIL_INCLUDE = {
  labels: { include: { label: true } },
  attachments: { orderBy: { createdAt: 'asc' } },
  body: true,
};

// ---------- Folder summary ----------

export async function getSummary(mailbox, user) {
  const [unreadByFolder, drafts, labels, quota] = await Promise.all([
    prisma.emailMessage.groupBy({ by: ['folder'], where: { mailboxId: mailbox.id, isRead: false }, _count: { _all: true } }),
    prisma.emailMessage.count({ where: { mailboxId: mailbox.id, folder: 'DRAFTS' } }),
    prisma.emailLabel.findMany({
      where: { userId: user.id },
      orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
      include: {
        _count: {
          select: { messages: { where: { message: { isRead: false, folder: { notIn: HIDDEN_FROM_ALL_MAIL } } } } },
        },
      },
    }),
    prisma.storageQuota.findUnique({ where: { mailboxId: mailbox.id } }),
  ]);
  const unread = Object.fromEntries(unreadByFolder.map((row) => [row.folder, row._count._all]));
  return {
    address: mailbox.emailAccount.address,
    unread: { INBOX: unread.INBOX ?? 0, SPAM: unread.SPAM ?? 0 },
    drafts,
    labels: labels.map((label) => ({ id: label.id, name: label.name, color: label.color, unread: label._count.messages })),
    storage: { usedBytes: Number(quota?.usedBytes ?? 0), quotaBytes: Number(quota?.quotaBytes ?? 0) },
  };
}

// ---------- Listing and reading ----------

export async function listMessages(mailboxId, query) {
  const { view, folder, labelId, q, from, to, subject, hasAttachment, unread, after, before, page, pageSize } = query;
  const and = [];

  if (view === 'STARRED') {
    and.push({ isStarred: true, folder: { notIn: HIDDEN_FROM_ALL_MAIL } });
  } else if (view === 'ALL') {
    and.push(folder ? { folder } : { folder: { notIn: HIDDEN_FROM_ALL_MAIL } });
  } else if (view === 'LABEL') {
    and.push({ labels: { some: { labelId } }, folder: { notIn: HIDDEN_FROM_ALL_MAIL } });
  } else {
    and.push({ folder: view });
  }

  if (q) {
    and.push({
      OR: [
        { subject: { contains: q, mode: 'insensitive' } },
        { fromAddress: { contains: q, mode: 'insensitive' } },
        { fromName: { contains: q, mode: 'insensitive' } },
        { recipientsText: { contains: q.toLowerCase() } },
        { snippet: { contains: q, mode: 'insensitive' } },
        { body: { is: { text: { contains: q, mode: 'insensitive' } } } },
      ],
    });
  }
  if (from) and.push({ OR: [{ fromAddress: { contains: from, mode: 'insensitive' } }, { fromName: { contains: from, mode: 'insensitive' } }] });
  if (to) and.push({ recipientsText: { contains: to.toLowerCase() } });
  if (subject) and.push({ subject: { contains: subject, mode: 'insensitive' } });
  if (hasAttachment) and.push({ hasAttachments: true });
  if (unread) and.push({ isRead: false });
  if (after) and.push({ receivedAt: { gte: new Date(after) } });
  if (before) and.push({ receivedAt: { lt: new Date(new Date(before).getTime() + 86_400_000) } });

  const where = { mailboxId, AND: and };
  const [total, rows] = await Promise.all([
    prisma.emailMessage.count({ where }),
    prisma.emailMessage.findMany({
      where,
      include: LIST_INCLUDE,
      orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { items: rows.map(toListItem), total, page, pageSize };
}

export async function getMessage(mailboxId, id) {
  const message = await prisma.emailMessage.findFirst({ where: { id, mailboxId }, include: DETAIL_INCLUDE });
  if (!message) throw new AppError(404, 'MESSAGE_NOT_FOUND', 'That message no longer exists.');

  const { html, text } = await getMailProvider().loadBody(message);
  return {
    ...toListItem(message),
    ccAddresses: message.ccAddresses,
    bccAddresses: message.bccAddresses,
    sentAt: message.sentAt,
    html: sanitizeMessageHtml(html || textToHtml(text)),
    attachments: message.attachments.map(toAttachmentDto),
    deliveryDetail: message.deliveryDetail,
  };
}

// ---------- Drafts and sending ----------

async function resolveAttachments(mailboxId, ids, draftId) {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return [];
  const rows = await prisma.emailAttachment.findMany({
    where: {
      id: { in: unique },
      mailboxId,
      OR: [{ messageId: null }, ...(draftId ? [{ messageId: draftId }] : [])],
    },
  });
  if (rows.length !== unique.length) {
    throw new AppError(400, 'ATTACHMENT_INVALID', 'One of the attachments is no longer available. Remove it and attach it again.');
  }
  const byId = new Map(rows.map((row) => [row.id, row]));
  return unique.map((id) => byId.get(id));
}

/** Creates or updates the message that holds a draft or an outgoing message. */
async function writeOutgoing({ mailbox, user, input, folder, extra = {} }) {
  const { draftId, to, cc, bcc, subject, html, attachmentIds } = input;

  if (draftId) {
    const existing = await prisma.emailMessage.findFirst({ where: { id: draftId, mailboxId: mailbox.id, folder: 'DRAFTS' } });
    if (!existing) throw new AppError(404, 'DRAFT_NOT_FOUND', 'That draft no longer exists.');
  }

  const cleanHtml = sanitizeMessageHtml(html);
  const text = htmlToText(cleanHtml);
  const attachments = await resolveAttachments(mailbox.id, attachmentIds, draftId);
  const sizeBytes = Buffer.byteLength(cleanHtml) + attachments.reduce((sum, file) => sum + file.sizeBytes, 0);
  if (sizeBytes > MAX_MESSAGE_BYTES) {
    throw new AppError(413, 'MESSAGE_TOO_LARGE', `A message can be at most ${env.MAX_MESSAGE_MB} MB including attachments.`);
  }

  const fields = {
    subject,
    fromName: user.displayName,
    fromAddress: mailbox.emailAccount.address,
    toAddresses: to,
    ccAddresses: cc,
    bccAddresses: bcc,
    recipientsText: [...to, ...cc].join(' ').toLowerCase(),
    snippet: buildSnippet(text),
    hasAttachments: attachments.length > 0,
    sizeBytes,
    receivedAt: new Date(),
    folder,
    ...extra,
  };
  const body = { html: cleanHtml, text };
  const keepIds = attachments.map((file) => file.id);
  let removedKeys = [];

  const message = await prisma.$transaction(async (tx) => {
    let saved;
    if (draftId) {
      saved = await tx.emailMessage.update({
        where: { id: draftId },
        data: { ...fields, body: { upsert: { create: body, update: body } } },
      });
      const removed = await tx.emailAttachment.findMany({ where: { messageId: saved.id, id: { notIn: keepIds } } });
      removedKeys = removed.map((file) => file.storageKey);
      await tx.emailAttachment.deleteMany({ where: { id: { in: removed.map((file) => file.id) } } });
    } else {
      const id = randomUUID();
      saved = await tx.emailMessage.create({
        data: { id, providerMessageId: id, mailboxId: mailbox.id, isRead: true, ...fields, body: { create: body } },
      });
    }
    if (keepIds.length > 0) {
      await tx.emailAttachment.updateMany({ where: { id: { in: keepIds }, mailboxId: mailbox.id }, data: { messageId: saved.id } });
    }
    return saved;
  });

  await removeFiles(removedKeys);
  return { message, cleanHtml, attachments };
}

export async function saveDraft(mailbox, user, input) {
  const { message } = await writeOutgoing({ mailbox, user, input, folder: 'DRAFTS' });
  await recalculateUsage(mailbox.id);
  return getMessage(mailbox.id, message.id);
}

export async function sendMessage(mailbox, user, input) {
  const recipients = [...new Set([...input.to, ...input.cc, ...input.bcc])];
  if (recipients.length === 0) throw new AppError(400, 'NO_RECIPIENTS', 'Add at least one recipient.', { to: ['Add at least one recipient.'] });

  const quota = await prisma.storageQuota.findUnique({ where: { mailboxId: mailbox.id } });
  if (quota && quota.usedBytes >= quota.quotaBytes) {
    throw new AppError(413, 'MAILBOX_FULL', 'Your mailbox is full. Delete some messages and try again.');
  }

  const { message, cleanHtml, attachments } = await writeOutgoing({
    mailbox,
    user,
    input,
    folder: 'SENT',
    extra: { isRead: true, sentAt: new Date(), senderVerified: true },
  });

  let results;
  try {
    results = await getMailProvider().deliver({
      sender: { userId: user.id, mailboxId: mailbox.id, address: mailbox.emailAccount.address, displayName: user.displayName },
      message: { id: message.id, subject: input.subject, html: cleanHtml, to: input.to, cc: input.cc, sizeBytes: message.sizeBytes },
      attachments,
      recipients,
    });
  } catch (error) {
    console.error('[mail] delivery error', error);
    results = recipients.map((address) => ({ address, status: 'failed', reason: 'The mail system is unavailable. Try again later.' }));
  }

  const status = results.some((r) => r.status === 'failed')
    ? 'FAILED'
    : results.some((r) => r.status === 'pending')
      ? 'PENDING'
      : 'DELIVERED';
  await prisma.emailMessage.update({ where: { id: message.id }, data: { deliveryStatus: status, deliveryDetail: results } });
  await recalculateUsage(mailbox.id);

  return { id: message.id, delivery: { status, results } };
}

// ---------- Bulk actions ----------

const MOVES = {
  archive: { target: 'ARCHIVE', from: ['INBOX', 'SENT', 'SPAM', 'TRASH'] },
  trash: { target: 'TRASH', from: ['INBOX', 'SENT', 'DRAFTS', 'SPAM', 'ARCHIVE'] },
  spam: { target: 'SPAM', from: ['INBOX', 'ARCHIVE', 'TRASH'] },
  notSpam: { target: 'INBOX', from: ['SPAM'] },
  moveToInbox: { target: 'INBOX', from: ['ARCHIVE', 'SPAM', 'TRASH', 'SENT'] },
};
const FLAGS = {
  markRead: { isRead: true },
  markUnread: { isRead: false },
  star: { isStarred: true },
  unstar: { isStarred: false },
};

async function deleteForever(mailbox, rows) {
  if (rows.length === 0) return 0;
  const ids = rows.map((row) => row.id);
  const files = await prisma.emailAttachment.findMany({ where: { messageId: { in: ids } }, select: { storageKey: true } });
  await prisma.emailMessage.deleteMany({ where: { id: { in: ids }, mailboxId: mailbox.id } });
  await removeFiles(files.map((file) => file.storageKey));
  await recalculateUsage(mailbox.id);
  return ids.length;
}

export async function bulkAction(mailbox, user, { ids, action, labelId }) {
  const rows = await prisma.emailMessage.findMany({
    where: { id: { in: ids }, mailboxId: mailbox.id },
    select: { id: true, folder: true, previousFolder: true },
  });
  if (rows.length === 0) return { affected: 0 };
  const rowIds = rows.map((row) => row.id);
  const provider = getMailProvider();
  let affected = rows.length;

  if (FLAGS[action]) {
    await prisma.emailMessage.updateMany({ where: { id: { in: rowIds } }, data: FLAGS[action] });
  } else if (MOVES[action]) {
    const { target, from } = MOVES[action];
    affected = 0;
    for (const folder of from) {
      const group = rows.filter((row) => row.folder === folder).map((row) => row.id);
      if (group.length === 0) continue;
      await prisma.emailMessage.updateMany({ where: { id: { in: group } }, data: { folder: target, previousFolder: folder } });
      affected += group.length;
    }
  } else if (action === 'restore') {
    for (const row of rows.filter((r) => r.folder === 'TRASH' || r.folder === 'SPAM')) {
      const target = row.previousFolder && !['TRASH', 'SPAM'].includes(row.previousFolder) ? row.previousFolder : 'INBOX';
      await prisma.emailMessage.update({ where: { id: row.id }, data: { folder: target, previousFolder: null } });
    }
    affected = rows.filter((r) => r.folder === 'TRASH' || r.folder === 'SPAM').length;
  } else if (action === 'addLabel' || action === 'removeLabel') {
    const label = await prisma.emailLabel.findFirst({ where: { id: labelId, userId: user.id } });
    if (!label) throw new AppError(404, 'LABEL_NOT_FOUND', 'That label no longer exists.');
    if (action === 'addLabel') {
      await prisma.emailMessageLabel.createMany({ data: rowIds.map((messageId) => ({ messageId, labelId })), skipDuplicates: true });
    } else {
      await prisma.emailMessageLabel.deleteMany({ where: { labelId, messageId: { in: rowIds } } });
    }
  } else if (action === 'deleteForever') {
    const deletable = rows.filter((row) => ['TRASH', 'SPAM', 'DRAFTS'].includes(row.folder));
    affected = await deleteForever(mailbox, deletable);
  }

  await provider.onMessagesChanged(mailbox, rows, { action });
  return { affected };
}

export async function emptyTrash(mailbox) {
  const rows = await prisma.emailMessage.findMany({ where: { mailboxId: mailbox.id, folder: 'TRASH' }, select: { id: true } });
  return { affected: await deleteForever(mailbox, rows) };
}
