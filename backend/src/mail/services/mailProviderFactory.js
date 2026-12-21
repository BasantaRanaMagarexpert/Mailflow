import { env } from '../../config/env.js';
import { LocalMailProvider } from '../providers/local/localMailProvider.js';

let instance;

/** Returns the provider selected by MAIL_MODE. */
export function getMailProvider() {
  if (instance) return instance;

  switch (env.MAIL_MODE) {
    case 'local':
      instance = new LocalMailProvider();
      break;
    case 'self-hosted':
      // The SMTP/IMAP provider is built in Phase 6. Fail loudly instead of pretending.
      throw new Error(
        'MAIL_MODE=self-hosted needs the SMTP/IMAP provider, which is added in Phase 6. Use MAIL_MODE=local for now.',
      );
    default:
      throw new Error(`Unknown MAIL_MODE: ${env.MAIL_MODE}`);
  }
  return instance;
}
