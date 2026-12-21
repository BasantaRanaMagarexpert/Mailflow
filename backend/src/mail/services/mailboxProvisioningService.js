import { getMailProvider } from './mailProviderFactory.js';

/**
 * Asks the active provider to create the mailbox behind a MailFlow address.
 * With a real server (Phase 6) the provider calls a least-privilege provisioning
 * endpoint on the mail server. No shell commands run from web requests and no
 * server credentials ever reach the browser.
 */
export async function provisionMailbox(input) {
  return getMailProvider().provisionMailbox(input);
}

export async function deprovisionMailbox(input) {
  return getMailProvider().deprovisionMailbox(input);
}
