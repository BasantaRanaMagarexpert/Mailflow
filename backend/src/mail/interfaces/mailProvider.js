/**
 * Contract every mail provider must satisfy.
 *
 * The API talks only to this interface, never to SMTP, IMAP or the local store
 * directly. MAIL_MODE picks the implementation, so connecting your own mail
 * server later changes no controller and no React component.
 *
 *   local        built-in mail between MailFlow accounts (this phase)
 *   self-hosted  Postfix (SMTP) + Dovecot (IMAP) on your Ubuntu server (Phase 6)
 *
 * Methods a provider has not implemented throw NOT_IMPLEMENTED, so a gap is
 * always an explicit error and never a silent no-op.
 */
export class MailProvider {
  /** @returns {'local'|'self-hosted'} */
  get mode() {
    throw notImplemented(this, 'mode');
  }

  /** Create the mailbox. Returns { providerRef }. */
  async provisionMailbox(_input) { throw notImplemented(this, 'provisionMailbox'); }

  /** Make sure a mailbox has its default labels and welcome message (idempotent). */
  async ensureInitialized(_input) { throw notImplemented(this, 'ensureInitialized'); }

  /** Remove a mailbox. Must honour the retention policy before deleting data. */
  async deprovisionMailbox(_input) { throw notImplemented(this, 'deprovisionMailbox'); }

  /** Connectivity snapshot for the admin dashboard. */
  async getHealth() { throw notImplemented(this, 'getHealth'); }

  /** Returns { html, text } for a stored message. */
  async loadBody(_message) { throw notImplemented(this, 'loadBody'); }

  /**
   * Delivers a sent message. Returns one result per recipient:
   * { address, status: 'delivered' | 'pending' | 'failed', reason? }
   */
  async deliver(_input) { throw notImplemented(this, 'deliver'); }

  /** Streams an attachment that is not stored on local disk (IMAP). */
  async fetchRemoteAttachment(_attachment) { throw notImplemented(this, 'fetchRemoteAttachment'); }

  /** Called after flags, folder or deletion changes so a real server can mirror them. */
  async onMessagesChanged(_mailbox, _messages, _change) {}
}

export function notImplemented(provider, method) {
  const error = new Error(`${provider.constructor.name}.${method} is not implemented yet.`);
  error.code = 'NOT_IMPLEMENTED';
  return error;
}
