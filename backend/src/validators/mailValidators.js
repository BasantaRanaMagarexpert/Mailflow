import { z } from 'zod';

const uuid = z.string().uuid();
const address = z.string().trim().toLowerCase().email('Enter a valid email address.').max(254);
const recipients = z.array(address).max(100, 'A message can have at most 100 recipients.').default([]);
const flag = z.preprocess((value) => (value === 'true' ? true : value === 'false' ? false : undefined), z.boolean().optional());
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD.').optional();

export const FOLDERS = ['INBOX', 'SENT', 'DRAFTS', 'SPAM', 'TRASH', 'ARCHIVE'];

export const idParams = z.object({ id: uuid });

export const listQuery = z
  .object({
    view: z.enum([...FOLDERS, 'STARRED', 'ALL', 'LABEL']).default('INBOX'),
    folder: z.enum(FOLDERS).optional(),
    labelId: uuid.optional(),
    q: z.string().trim().max(200).optional(),
    from: z.string().trim().max(200).optional(),
    to: z.string().trim().max(200).optional(),
    subject: z.string().trim().max(200).optional(),
    hasAttachment: flag,
    unread: flag,
    after: dateOnly,
    before: dateOnly,
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(50),
  })
  .refine((query) => query.view !== 'LABEL' || query.labelId, { message: 'labelId is required for label views.', path: ['labelId'] });

const messageFields = {
  to: recipients,
  cc: recipients,
  bcc: recipients,
  subject: z.string().trim().max(300, 'Subject must be 300 characters or fewer.').default(''),
  html: z.string().max(1_000_000, 'The message is too long.').default(''),
  attachmentIds: z.array(uuid).max(10, 'You can attach up to 10 files.').default([]),
  draftId: uuid.optional(),
};

export const draftBody = z.object(messageFields).strict();
export const sendBody = z.object(messageFields).strict();

export const bulkBody = z
  .object({
    ids: z.array(uuid).min(1).max(200),
    action: z.enum([
      'markRead', 'markUnread', 'star', 'unstar', 'archive', 'trash', 'spam', 'notSpam',
      'moveToInbox', 'restore', 'addLabel', 'removeLabel', 'deleteForever',
    ]),
    labelId: uuid.optional(),
  })
  .strict()
  .refine((body) => !['addLabel', 'removeLabel'].includes(body.action) || body.labelId, {
    message: 'Choose a label.',
    path: ['labelId'],
  });

export const labelBody = z
  .object({
    name: z.string().trim().min(1, 'Enter a label name.').max(30, 'Use 30 characters or fewer.'),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Choose a colour.').default('#1a3a70'),
  })
  .strict();

export const labelUpdateBody = z
  .object({
    name: z.string().trim().min(1, 'Enter a label name.').max(30, 'Use 30 characters or fewer.').optional(),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Choose a colour.').optional(),
  })
  .strict()
  .refine((body) => body.name || body.color, { message: 'Nothing to change.' });

export const copyAttachmentsBody = z.object({ attachmentIds: z.array(uuid).min(1).max(10) }).strict();
