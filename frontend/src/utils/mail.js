export const FOLDER_ROUTES = {
  inbox: 'INBOX', starred: 'STARRED', sent: 'SENT', drafts: 'DRAFTS', spam: 'SPAM', trash: 'TRASH', archive: 'ARCHIVE',
};
export const FOLDER_TITLES = {
  INBOX: 'Inbox', STARRED: 'Starred', SENT: 'Sent', DRAFTS: 'Drafts', SPAM: 'Spam', TRASH: 'Trash', ARCHIVE: 'Archive', ALL: 'Search results',
};
export const folderPath = (folder) => `/mail/${folder.toLowerCase()}`;

const sameDay = (a, b) => a.toDateString() === b.toDateString();

export function formatListDate(iso) {
  const date = new Date(iso);
  const now = new Date();
  if (sameDay(date, now)) return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (date.getFullYear() === now.getFullYear()) return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatFullDate(iso) {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export const localPart = (address = '') => address.split('@')[0];
export const senderName = (message) => message.fromName || localPart(message.fromAddress) || 'Unknown sender';

export function initialsOf(name = '') {
  const parts = name.replace(/[<>@.]/g, ' ').split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[1][0]).toUpperCase();
}

const AVATARS = [
  ['#e3ecfa', '#27487d'], ['#dff3f0', '#10675f'], ['#efe6fb', '#5b3a97'],
  ['#fdeed9', '#8a5311'], ['#fbe5ea', '#9b2c47'], ['#e6f3e2', '#2f6a2a'],
];
export function avatarColors(seed = '') {
  let hash = 0;
  for (const char of seed.toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const [background, color] = AVATARS[hash % AVATARS.length];
  return { background, color };
}

export const escapeHtml = (text = '') =>
  String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const isValidEmail = (value) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/.test(value);

export const signatureHtml = (signature) =>
  signature ? `<div><br>-- <br>${escapeHtml(signature).replace(/\n/g, '<br>')}</div>` : '';

const prefixed = (subject, prefix) => (new RegExp(`^${prefix}:`, 'i').test(subject) ? subject : `${prefix}: ${subject || ''}`.trim());

/** Who a reply goes to. Replying to your own sent message writes to its original recipients. */
export function buildReply(message, { all, me, signature }) {
  const mine = message.fromAddress === me;
  const to = mine ? [...message.toAddresses] : [message.fromAddress];
  let cc = [];
  if (all) {
    const rest = [...message.toAddresses, ...message.ccAddresses].filter((a) => a !== me && !to.includes(a));
    if (mine) cc = message.ccAddresses.filter((a) => a !== me);
    else cc = [...new Set(rest)];
  }
  const intro = `On ${formatFullDate(message.receivedAt)}, ${escapeHtml(senderName(message))} &lt;${escapeHtml(message.fromAddress)}&gt; wrote:`;
  return {
    to, cc, bcc: [],
    subject: prefixed(message.subject, 'Re'),
    html: `<p><br></p>${signatureHtml(signature)}<p>${intro}</p><blockquote>${message.html}</blockquote>`,
    attachments: [],
  };
}

export function buildForward(message, { signature }) {
  const header =
    `<p>---------- Forwarded message ----------<br>` +
    `From: ${escapeHtml(senderName(message))} &lt;${escapeHtml(message.fromAddress)}&gt;<br>` +
    `Date: ${escapeHtml(formatFullDate(message.receivedAt))}<br>` +
    `Subject: ${escapeHtml(message.subject)}<br>` +
    `To: ${escapeHtml(message.toAddresses.join(', '))}</p>`;
  return {
    to: [], cc: [], bcc: [],
    subject: prefixed(message.subject, 'Fwd'),
    html: `<p><br></p>${signatureHtml(signature)}${header}${message.html}`,
    attachments: message.attachments ?? [],
    forwardAttachmentIds: (message.attachments ?? []).map((file) => file.id),
  };
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** i;
  return `${value >= 10 || i === 0 ? Math.round(value) : value.toFixed(1)} ${units[i]}`;
}

/** Reads /mail/... URLs: { kind, folder, labelId, messageId } */
export function parseMailPath(pathname) {
  const [, section, a, b, c] = pathname.split('/');
  if (section !== 'mail') return { kind: 'other' };
  if (a === 'settings') return { kind: 'settings' };
  if (a === 'search') return { kind: 'search', messageId: b };
  if (a === 'label') return { kind: 'label', labelId: b, messageId: c };
  return { kind: 'folder', folder: a, messageId: b };
}

export function listPathFor(parsed) {
  if (parsed.kind === 'search') return '/mail/search';
  if (parsed.kind === 'label') return `/mail/label/${parsed.labelId}`;
  if (parsed.kind === 'folder') return `/mail/${parsed.folder}`;
  return '/mail/inbox';
}
