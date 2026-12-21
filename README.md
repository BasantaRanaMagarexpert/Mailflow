# MailFlow

A web email platform: a Gmail-style mail client for everyone, an administrator console, and a replaceable mail-server layer. It is a working application today. You only need to connect your own mail server to exchange mail with the outside world.

## What works now

- **One sign-in page for everyone.** The backend reads the role from PostgreSQL and sends each person to the right place (`/admin/dashboard`, `/support/dashboard` or `/mail/inbox`).
- **Real mail between MailFlow accounts.** Compose, send, receive, reply, reply all, forward, drafts (with autosave), attachments (upload and download), stars, read/unread, archive, spam, trash and restore, bulk actions, custom labels, search with filters, notifications, help, print, account settings (name, signature, password).
- **Admins create accounts**, including Support staff. Each new account gets its own mailbox.
- **Mail to other providers (Gmail, Outlook, Yahoo) is accepted and queued, never faked.** It stays in Sent marked "Waiting for a mail server" until a server is connected.

## What needs your mail server

Sending to and receiving from other domains needs the Ubuntu server (Postfix and Dovecot). The code is ready for it behind `backend/src/mail/` (see [docs/architecture.md](docs/architecture.md)). Not built yet: the SMTP/IMAP provider and the `ubuntu-mail-server/` guides (Phases 6 and 7), the remaining admin pages (mailboxes, audit log viewer, settings, monitoring; Phase 4), and self-service password reset by email (administrators can create accounts today; people can change their own password in Settings).

## Roles

| Role | Lands on | Can create accounts for |
|---|---|---|
| SUPER_ADMIN | `/admin/dashboard` | ADMIN, SUPPORT, USER |
| ADMIN | `/admin/dashboard` | SUPPORT, USER |
| SUPPORT | `/support/dashboard` | nobody |
| USER | `/mail/inbox` | nobody |

SUPER_ADMIN is only ever created by the seed script, never through the API. Every role also has a mailbox, reachable from **My mail**.

## Setup on Windows (PowerShell)

### Fastest: the guided script

1. Install Node.js 20+ (https://nodejs.org) and PostgreSQL 16+ (https://www.postgresql.org/download/windows/).
2. From the `mailflow` folder:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\setup.ps1
   ```

   It asks for your PostgreSQL password, a password for the new `mailflow` database user, and your administrator email and password. It creates the database, writes `backend\.env`, installs packages, creates the tables and the administrator, and runs a health check.

### Or step by step

**1. Create the database**

```powershell
& "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres
```
```sql
CREATE USER mailflow WITH PASSWORD 'choose-a-password' CREATEDB;
CREATE DATABASE mailflow OWNER mailflow;
\q
```

**2. Backend**

```powershell
cd mailflow\backend
npm install
Copy-Item .env.example .env
notepad .env
```

Fill in `.env`: `DATABASE_URL` (URL-encode symbols in the password: `@` becomes `%40`), `SESSION_SECRET` (generate with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`), `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`. The email must end with `@` plus `MAIL_DOMAIN`.

```powershell
npx prisma generate
npx prisma migrate dev --name setup
npm run db:seed
npm run doctor
npm run dev
```

**3. Frontend (second window)**

```powershell
cd mailflow\frontend
npm install
npm run dev
```

Open http://localhost:5173 (exactly `localhost`, not `127.0.0.1`).

If PowerShell says "running scripts is disabled", run once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

### Upgrading from the earlier version

```powershell
cd backend
npm install
npx prisma generate
npx prisma migrate dev --name mail
npm run db:seed
```

## Can't sign in?

```powershell
cd backend
npm run doctor
```

It checks `.env`, the database connection, the tables, the roles, and that the administrator exists and that the password in `.env` matches the stored one. It prints the fix next to anything wrong. `npm run admin:reset` creates the administrator or resets its password and status from `.env`.

Other common causes: the backend is not running (start `npm run dev` in `backend`); you opened `127.0.0.1` instead of `localhost`; you changed `.env` without restarting the backend.

## Accounts

| Email | Password | Role |
|---|---|---|
| your `SEED_ADMIN_EMAIL` | your `SEED_ADMIN_PASSWORD` | SUPER_ADMIN |
| basanta@mailflow.com | UserDemo123! | USER |
| support@mailflow.com | SupportDemo123! | SUPPORT |

The last two are **development accounts** with published passwords, created only when `NODE_ENV` is not `production`. Delete them and use a strong administrator password before any real deployment. Only Argon2id hashes are stored.

## Try it

1. Sign in as the administrator, open **Users**, choose **Create account**, pick **Support**, generate a password, and copy the address and password shown.
2. Create two **User** accounts the same way, then sign in as each in a separate browser window (or a private window).
3. Send a message with an attachment from one to the other. It arrives immediately, with a **Verified** badge.
4. Send to a Gmail address: the message sits in Sent as "Waiting to send" until a mail server is connected.
5. Send to an address that does not exist: a delivery-failure message arrives in your inbox.

## Tests

```powershell
cd backend
npm test            # fast checks, no database needed
npm run test:db     # end-to-end API test against your PostgreSQL (needs the seed)
```

`test:db` signs in as real users and covers roles, Support creation, sending with attachments, drafts, labels, search, notifications and password change. It creates uniquely named accounts, so it can be repeated.

## Security measures in place

Argon2id hashing; random session tokens stored only as HMACs; HTTP-only SameSite cookies (Secure in production); session expiry and revocation on suspension and password change; CSRF token plus Origin check; rate limits on sign-in, sending and password changes; Zod validation on every input; Helmet headers; permissions re-read from PostgreSQL on every request; every mail query scoped to the signed-in person's own mailbox; message HTML sanitized on save and on read (no scripts, styles, images or forms); executable attachments refused; attachments are only ever served as downloads, under random file names; audit records for sign-ins, failed sign-ins, password changes and account creation.

## Folder layout

```
backend/    Express API, Prisma schema, mail providers, tests, scripts/doctor.js
frontend/   Vite + React app (mail client, admin console, login)
setup.ps1   Guided Windows setup
docs/       Architecture notes
database/   Notes on the database
```
