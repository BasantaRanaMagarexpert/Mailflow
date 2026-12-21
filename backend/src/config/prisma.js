import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { env } from './env.js';

// Prisma's Rust-free client talks to PostgreSQL through the "pg" driver, so there is no
// native query-engine binary to download. The "schema" URL parameter is Prisma-specific,
// so it is passed separately.
const url = new URL(env.DATABASE_URL);
const schema = url.searchParams.get('schema') ?? 'public';
url.searchParams.delete('schema');

export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url.toString() }, { schema }),
  log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});
