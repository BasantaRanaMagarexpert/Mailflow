import 'dotenv/config';
import { z } from 'zod';

// Treat blank values in .env (e.g. "SMTP_HOST=") as "not set".
const blankToUndefined = (value) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optionalString = z.preprocess(blankToUndefined, z.string().optional());
const number = (fallback) =>
  z.preprocess(blankToUndefined, z.coerce.number().int().positive().default(fallback));
const flag = (fallback) =>
  z
    .preprocess(blankToUndefined, z.enum(['true', 'false']).default(fallback))
    .transform((value) => value === 'true');

const DOMAIN_PATTERN = /^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: number(4000),
    FRONTEND_ORIGIN: z.preprocess(blankToUndefined, z.string().url().default('http://localhost:5173')),
    TRUST_PROXY: flag('false'),

    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
    SESSION_TTL_HOURS: number(8),
    SESSION_REMEMBER_DAYS: number(30),

    // "local" = built-in mail between MailFlow accounts. "demo" is accepted as an old name for it.
    MAIL_MODE: z
      .preprocess(blankToUndefined, z.enum(['local', 'demo', 'self-hosted']).default('local'))
      .transform((mode) => (mode === 'demo' ? 'local' : mode)),
    MAIL_DOMAIN: z.preprocess(
      blankToUndefined,
      z.string().trim().toLowerCase().regex(DOMAIN_PATTERN, 'MAIL_DOMAIN must be a valid domain').default('mailflow.com'),
    ),
    DEFAULT_MAILBOX_QUOTA_MB: number(15360),
    STORAGE_DIR: z.preprocess(blankToUndefined, z.string().default('./storage')),
    MAX_ATTACHMENT_MB: number(10),
    MAX_MESSAGE_MB: number(25),

    SMTP_HOST: optionalString,
    SMTP_PORT: number(587),
    SMTP_SECURE: flag('false'),
    SMTP_USERNAME: optionalString,
    SMTP_PASSWORD: optionalString,

    IMAP_HOST: optionalString,
    IMAP_PORT: number(993),
    IMAP_SECURE: flag('true'),
    IMAP_USERNAME: optionalString,
    IMAP_PASSWORD: optionalString,

    MAIL_SERVER_HOSTNAME: optionalString,
    MAIL_SERVER_TLS: flag('true'),
  })
  .superRefine((value, ctx) => {
    if (value.MAIL_MODE !== 'self-hosted') return;
    for (const key of ['SMTP_HOST', 'SMTP_USERNAME', 'SMTP_PASSWORD', 'IMAP_HOST', 'IMAP_USERNAME', 'IMAP_PASSWORD']) {
      if (!value[key]) {
        ctx.addIssue({ code: 'custom', path: [key], message: `${key} is required when MAIL_MODE=self-hosted` });
      }
    }
  });

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('\nInvalid environment configuration (check backend/.env):');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.') || 'env'}: ${issue.message}`);
  }
  console.error('');
  process.exit(1);
}

export const env = Object.freeze(parsed.data);
