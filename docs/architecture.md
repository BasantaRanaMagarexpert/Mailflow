# MailFlow architecture

## Layers

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | Vite, React (JSX), React Router, React Hook Form, Axios | Screens and navigation. Hides things the user cannot use. Enforces nothing. |
| API | Node.js, Express 5, Zod | Authentication, authorization, validation, audit, orchestration. |
| Data | PostgreSQL via Prisma | Users, roles, permissions, sessions, mailbox metadata, audit log. |
| Mail | Provider interface in `backend/src/mail/` | `local` provider now (mail between MailFlow accounts); Postfix/Dovecot over SMTP/IMAP next. |

## Sign-in flow

1. The browser asks `GET /api/auth/csrf`, which sets an HTTP-only token cookie and returns the same token.
2. `POST /api/auth/login` carries the token in `X-CSRF-Token`, plus email and password.
3. The API checks the address ends with `@MAIL_DOMAIN`, finds the user, verifies the Argon2id hash (a dummy hash is checked when the user does not exist, so timing does not reveal accounts) and then checks the account is ACTIVE.
4. It creates a session: a random token goes into an HTTP-only cookie, and only its HMAC is stored in PostgreSQL.
5. The response carries the user, their permissions and `redirectTo`, computed from the role rows in the database.
6. Every later request re-reads the session, status, roles and permissions from PostgreSQL.

## Authorization

- Permissions are rows (`users.create`, `roles.assign.SUPPORT`, ...). Roles group them. The catalog and defaults live in `backend/src/config/permissions.js` and are copied into the database by the seed.
- `requirePermission(...)` guards routes. Services that change data check again (defense in depth).
- Role assignment is its own permission per role. ADMIN holds `roles.assign.SUPPORT` and `roles.assign.USER`. Nobody holds a SUPER_ADMIN assignment permission, so that role cannot be granted through the API.
- Support has no `email.content.inspect`. Private message content access (Phase 4) will require that permission, a typed reason, and a successful audit write before anything is returned.

## Creating an account

1. Validate input (username rules, reserved names, password policy, role is one of ADMIN/SUPPORT/USER).
2. Check the actor holds `roles.assign.<role>`.
3. In one transaction create the user, address, mailbox (PROVISIONING), quota and role link.
4. Call the mail provider to provision the mailbox.
5. Mark the mailbox ACTIVE only after that succeeds. If provisioning fails, the new account is removed and the admin sees a clear error.
6. Write an audit entry.

## Mail

- `MailProvider` (`mail/interfaces/mailProvider.js`) is the contract: provisioning, body loading, delivery, remote attachments and a change hook. Unimplemented methods throw `NOT_IMPLEMENTED`; nothing silently succeeds.
- `LocalMailProvider` is the built-in implementation. Delivery between `@MAIL_DOMAIN` accounts writes the recipient's inbox copy (with its own copy of any attachments). An unknown address or a full mailbox produces a delivery-failure message from `mailer-daemon@`. Addresses on other domains are recorded as `pending`; the message is never reported as delivered.
- `mailService` owns everything shared by all providers: folders, flags, labels, search, drafts, bulk actions and quotas, all scoped to the caller's own mailbox. `messageStore` writes messages, bodies and attachment rows.
- Message metadata always lives in PostgreSQL. In local mode bodies live there too and attachment files live under `STORAGE_DIR`. With a mail server, bodies and attachments stay on the server and are fetched on demand (`loadBody`, `fetchRemoteAttachment`).

### Connecting your mail server later

1. Build the SMTP/IMAP provider (Nodemailer, ImapFlow, Mailparser) against the same interface and register it in `mailProviderFactory.js` for `MAIL_MODE=self-hosted`.
2. Send messages whose `deliveryStatus` is `PENDING` through SMTP, and sync inbox mail by IMAP UID into `EmailMessage` (`providerMessageId` and `syncState` exist for this).
3. No controller, route or React component changes. The UI already shows pending and failed deliveries.

## Sanitizing and downloads

HTML is cleaned with an allow-list on save and again on read. Attachments are checked by extension, stored under random names in a per-mailbox folder, and always sent with `Content-Disposition: attachment` and a generic content type.
