import { prisma } from '../config/prisma.js';
import { getMailProvider } from '../mail/services/mailProviderFactory.js';
import { AppError } from '../utils/appError.js';

/**
 * Loads the signed-in person's own mailbox into req.mailbox. Every mail route runs after
 * this, and every query is scoped by req.mailbox.id, so nobody can reach another mailbox.
 */
export async function requireMailbox(req, _res, next) {
  const mailbox = await prisma.mailbox.findFirst({
    where: { emailAccount: { userId: req.auth.user.id } },
    include: { emailAccount: true },
  });
  if (!mailbox || mailbox.status !== 'ACTIVE') {
    throw new AppError(403, 'MAILBOX_UNAVAILABLE', 'Your mailbox is not available. Contact your administrator.');
  }
  // Older accounts created before mail existed get their default labels and welcome message here.
  await getMailProvider().ensureInitialized({
    mailboxId: mailbox.id,
    userId: req.auth.user.id,
    address: mailbox.emailAccount.address,
    displayName: req.auth.user.displayName,
  });
  req.mailbox = mailbox;
  next();
}
