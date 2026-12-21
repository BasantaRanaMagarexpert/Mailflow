# Database

PostgreSQL, managed with Prisma.

- Schema: `backend/prisma/schema.prisma`
- Migrations: `backend/prisma/migrations/` (created by `npx prisma migrate dev --name init`; commit them)
- Seed: `backend/prisma/seed.js` (run with `npm run db:seed` from `backend/`)

Prisma expects the schema and migrations next to its config, so they live in `backend/prisma/` rather than here. The mail server stays the source of truth for message content; PostgreSQL holds accounts, permissions, sessions, audit logs and message metadata for the UI.
