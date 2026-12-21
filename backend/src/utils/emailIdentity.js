// Pure helpers for MailFlow identities. No environment access, so they are easy to test.

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 32;
export const USERNAME_PATTERN = /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/;

export const RESERVED_USERNAMES = new Set([
  'postmaster', 'abuse', 'hostmaster', 'webmaster', 'mailer-daemon',
  'noreply', 'no-reply', 'root', 'security', 'dmarc', 'dkim', 'www', 'ftp',
]);

export const normalizeEmail = (value) => String(value ?? '').trim().toLowerCase();

/** True only when the address ends with exactly "@<domain>". */
export function isAddressInDomain(address, domain) {
  const normalized = normalizeEmail(address);
  const at = normalized.lastIndexOf('@');
  return at > 0 && normalized.slice(at + 1) === String(domain).toLowerCase();
}

export function isValidUsername(username) {
  return (
    typeof username === 'string' &&
    username.length >= USERNAME_MIN &&
    username.length <= USERNAME_MAX &&
    USERNAME_PATTERN.test(username) &&
    !username.includes('..')
  );
}

export const isReservedUsername = (username) => RESERVED_USERNAMES.has(String(username).toLowerCase());

export const buildAddress = (username, domain) => `${String(username).toLowerCase()}@${String(domain).toLowerCase()}`;
