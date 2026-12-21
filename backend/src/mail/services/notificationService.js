import { prisma } from '../../config/prisma.js';

/**
 * Notifications are derived from real mail, not stored separately:
 * new unread messages in the inbox and sent messages that could not be delivered
 * or are waiting for a mail server.
 */
export async function getNotifications(mailbox, userId) {
  const account = await prisma.user.findUnique({ where: { id: userId }, select: { notificationsSeenAt: true } });
  const seenAt = account?.notificationsSeenAt ?? new Date(0);
  const [incoming, issues] = await Promise.all([
    prisma.emailMessage.findMany({
      where: { mailboxId: mailbox.id, folder: 'INBOX', isRead: false },
      orderBy: { receivedAt: 'desc' },
      take: 8,
      select: { id: true, fromName: true, fromAddress: true, subject: true, receivedAt: true },
    }),
    prisma.emailMessage.findMany({
      where: { mailboxId: mailbox.id, folder: 'SENT', deliveryStatus: { in: ['PENDING', 'FAILED'] } },
      orderBy: { receivedAt: 'desc' },
      take: 5,
      select: { id: true, subject: true, deliveryStatus: true, receivedAt: true },
    }),
  ]);

  const items = [
    ...incoming.map((m) => ({
      id: `new-${m.id}`,
      type: 'new_message',
      messageId: m.id,
      folder: 'INBOX',
      title: `New message from ${m.fromName || m.fromAddress}`,
      detail: m.subject || '(no subject)',
      at: m.receivedAt,
      isNew: m.receivedAt > seenAt,
    })),
    ...issues.map((m) => ({
      id: `delivery-${m.id}`,
      type: m.deliveryStatus === 'FAILED' ? 'delivery_failed' : 'delivery_pending',
      messageId: m.id,
      folder: 'SENT',
      title: m.deliveryStatus === 'FAILED' ? 'A message could not be delivered' : 'A message is waiting for a mail server',
      detail: m.subject || '(no subject)',
      at: m.receivedAt,
      isNew: m.receivedAt > seenAt,
    })),
  ].sort((a, b) => b.at - a.at);

  return { items, hasNew: items.some((item) => item.isNew) };
}

export const markNotificationsSeen = (userId) =>
  prisma.user.update({ where: { id: userId }, data: { notificationsSeenAt: new Date() } });
