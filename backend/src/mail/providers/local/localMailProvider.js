import { env } from '../../../config/env.js';
import { prisma } from '../../../config/prisma.js';
import { isAddressInDomain } from '../../../utils/emailIdentity.js';
import { MailProvider, notImplemented } from '../../interfaces/mailProvider.js';
import { copyFile, removeFiles } from '../../services/attachmentStorage.js';
import { insertMessage, recalculateUsage } from '../../services/messageStore.js';

export const DEFAULT_LABELS = [
  { name: 'Work', color: '#2563eb' },
  { name: 'Finance', color: '#0d9488' },
  { name: 'Personal', color: '#9333ea' },
];

const escapeHtml = (text) =>
  String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Built-in provider. Mail between MailFlow accounts is delivered inside the platform
 * and stored in PostgreSQL plus local attachment files. Mail for other domains cannot
 * leave without a mail server, so it is reported as "pending" and never as delivered.
 */
export class LocalMailProvider extends MailProvider {
  get mode() {
    return 'local';
  }

  async provisionMailbox({ mailboxId, userId, address, displayName }) {
    await this.ensureInitialized({ mailboxId, userId, address, displayName });
    return { providerRef: `local:${mailboxId}` };
  }

  async ensureInitialized({ mailboxId, userId, address, displayName }) {
    // Claiming the flag atomically means two requests cannot both create the defaults.
    const claim = await prisma.mailbox.updateMany({
      where: { id: mailboxId, initializedAt: null },
      data: { initializedAt: new Date() },
    });
    if (claim.count === 0) return;

    // Distinct timestamps keep the sidebar order: Work, Finance, Personal.
    const now = Date.now();
    await prisma.emailLabel.createMany({
      data: DEFAULT_LABELS.map((label, index) => ({ ...label, userId, createdAt: new Date(now + index) })),
      skipDuplicates: true,
    });

    const first = String(displayName).split(/\s+/)[0] || 'there';
    await insertMessage({
      mailboxId,
      folder: 'INBOX',
      fromName: 'MailFlow Team',
      fromAddress: `postmaster@${env.MAIL_DOMAIN}`,
      toAddresses: [address],
      subject: 'Welcome to MailFlow',
      senderVerified: true,
      html:
        `<p>Hi ${escapeHtml(first)},</p>` +
        `<p>Your mailbox <b>${escapeHtml(address)}</b> is ready.</p>` +
        `<p>Messages you send to other @${escapeHtml(env.MAIL_DOMAIN)} addresses arrive immediately. ` +
        `Messages to other email providers, such as Gmail or Outlook, are kept in your Sent folder and marked ` +
        `as waiting until your administrator connects a mail server.</p>` +
        `<p>Use labels to organise your mail and the search filters to find anything quickly.</p>` +
        `<p>The MailFlow Team</p>`,
    });
    await recalculateUsage(mailboxId);
  }

  async deprovisionMailbox() {
    return { removed: true };
  }

  async getHealth() {
    const pending = await prisma.emailMessage.count({ where: { deliveryStatus: 'PENDING' } });
    return {
      mode: 'local',
      smtp: { status: 'not_connected' },
      imap: { status: 'not_connected' },
      queue: { status: pending ? 'waiting' : 'empty', pending },
      checkedAt: new Date().toISOString(),
    };
  }

  async loadBody(message) {
    const body = message.body ?? (await prisma.emailMessageBody.findUnique({ where: { messageId: message.id } }));
    return { html: body?.html ?? '', text: body?.text ?? '' };
  }

  async deliver({ sender, message, attachments, recipients }) {
    const results = [];
    const failures = [];

    for (const address of recipients) {
      if (!isAddressInDomain(address, env.MAIL_DOMAIN)) {
        results.push({ address, status: 'pending', reason: 'Waiting for a mail server to send to other domains.' });
        continue;
      }

      const account = await prisma.emailAccount.findUnique({
        where: { address },
        include: { user: true, mailbox: { include: { storageQuota: true } } },
      });

      if (!account?.mailbox || account.mailbox.status !== 'ACTIVE' || account.user.status !== 'ACTIVE') {
        const reason = 'There is no active MailFlow account with this address.';
        results.push({ address, status: 'failed', reason });
        failures.push({ address, reason });
        continue;
      }

      const quota = account.mailbox.storageQuota;
      const incoming = message.sizeBytes;
      if (quota && quota.usedBytes + BigInt(incoming) > quota.quotaBytes) {
        const reason = 'The recipient mailbox is full.';
        results.push({ address, status: 'failed', reason });
        failures.push({ address, reason });
        continue;
      }

      const copiedKeys = [];
      try {
        const files = [];
        for (const file of attachments) {
          const storageKey = await copyFile(file.storageKey, account.mailbox.id);
          copiedKeys.push(storageKey);
          files.push({ ...file, storageKey });
        }
        await insertMessage({
          mailboxId: account.mailbox.id,
          folder: 'INBOX',
          fromName: sender.displayName,
          fromAddress: sender.address,
          toAddresses: message.to,
          ccAddresses: message.cc,
          subject: message.subject,
          html: message.html,
          sentAt: new Date(),
          senderVerified: true,
          attachments: files,
        });
        await recalculateUsage(account.mailbox.id);
        results.push({ address, status: 'delivered' });
      } catch (error) {
        console.error(`[local-mail] delivery to ${address} failed`, error);
        await removeFiles(copiedKeys);
        results.push({ address, status: 'failed', reason: 'Delivery failed. Please try again.' });
        failures.push({ address, reason: 'Delivery failed. Please try again.' });
      }
    }

    if (failures.length > 0) await this.#bounce(sender, message, failures);
    return results;
  }

  // Like a real mail system, the sender gets a delivery-failure notice in their inbox.
  async #bounce(sender, message, failures) {
    const list = failures
      .map((failure) => `<li><b>${escapeHtml(failure.address)}</b>: ${escapeHtml(failure.reason)}</li>`)
      .join('');
    await insertMessage({
      mailboxId: sender.mailboxId,
      folder: 'INBOX',
      fromName: 'Mail Delivery System',
      fromAddress: `mailer-daemon@${env.MAIL_DOMAIN}`,
      toAddresses: [sender.address],
      subject: `Delivery failure: ${message.subject || '(no subject)'}`,
      senderVerified: true,
      html:
        `<p>Your message could not be delivered to these recipients:</p><ul>${list}</ul>` +
        `<p>Check the address and send it again.</p>`,
    });
    await recalculateUsage(sender.mailboxId);
  }

  async fetchRemoteAttachment() {
    throw notImplemented(this, 'fetchRemoteAttachment');
  }
}
