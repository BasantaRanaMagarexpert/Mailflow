// Checks everything the sign-in depends on and says what to fix.
//
//   npm run doctor            check only
//   npm run admin:reset       also (re)create the admin account from SEED_ADMIN_* in .env

import fs from 'node:fs';
import path from 'node:path';

const FIX = process.argv.includes('--fix');
const ok = (text) => console.log(`  \u2714 ${text}`);
const bad = (text, hint) => {
  console.log(`  \u2718 ${text}`);
  if (hint) console.log(`      -> ${hint}`);
};
let failed = false;
const fail = (text, hint) => { failed = true; bad(text, hint); };

console.log('\nMailFlow doctor\n');

if (!fs.existsSync(path.resolve('.env'))) {
  fail('backend/.env was not found', 'Copy .env.example to .env and fill it in (see README, step 3).');
  process.exit(1);
}
ok('backend/.env found');

const { env } = await import('../src/config/env.js'); // prints the exact problem and exits if a value is wrong
ok(`settings are valid (domain @${env.MAIL_DOMAIN}, mail mode ${env.MAIL_MODE})`);

const { prisma } = await import('../src/config/prisma.js');
const { verifyPassword, hashPassword } = await import('../src/services/passwordService.js');
const { isAddressInDomain, normalizeEmail } = await import('../src/utils/emailIdentity.js');

function explain(error) {
  const text = `${error?.message ?? ''} ${error?.meta?.driverAdapterError?.cause?.originalMessage ?? ''}`;
  if (error?.code === 'P1001' || /ECONNREFUSED|not reach/i.test(text)) {
    return 'PostgreSQL is not reachable. Start the PostgreSQL service and check the host and port in DATABASE_URL.';
  }
  if (/password authentication failed|28P01/i.test(text)) return 'PostgreSQL rejected the password. Check the user and password in DATABASE_URL (URL-encode symbols, e.g. @ becomes %40).';
  if (/does not exist/i.test(text) && /database/i.test(text)) return 'The database does not exist. Create it (README, step 2).';
  if (error?.code === 'P2021' || /relation .* does not exist|does not exist in the current database/i.test(text)) return 'The tables are missing. Run: npx prisma migrate dev';
  return String(error?.message ?? error).split('\n').filter(Boolean).pop();
}

try {
  await prisma.$queryRaw`SELECT 1`;
  ok('connected to PostgreSQL');
} catch (error) {
  fail('cannot connect to PostgreSQL', explain(error));
  process.exit(1);
}

let roles = 0;
try {
  roles = await prisma.role.count();
  if (roles === 0) fail('roles and permissions are missing', 'Run: npm run db:seed');
  else ok(`database tables exist, ${roles} roles loaded`);
} catch (error) {
  fail('database tables are missing or out of date', explain(error));
  await prisma.$disconnect();
  process.exit(1);
}

const adminEmail = normalizeEmail(process.env.SEED_ADMIN_EMAIL || `admin@${env.MAIL_DOMAIN}`);
const adminPassword = process.env.SEED_ADMIN_PASSWORD;

if (!isAddressInDomain(adminEmail, env.MAIL_DOMAIN)) {
  fail(`SEED_ADMIN_EMAIL (${adminEmail}) does not end with @${env.MAIL_DOMAIN}`, `Every account must use @${env.MAIL_DOMAIN}. Fix SEED_ADMIN_EMAIL or MAIL_DOMAIN in .env.`);
} else if (!adminPassword) {
  fail('SEED_ADMIN_PASSWORD is empty in .env', 'Add the administrator password to backend/.env.');
} else {
  const user = await prisma.user.findUnique({ where: { email: adminEmail }, include: { userRoles: { include: { role: true } } } });
  if (!user) {
    fail(`the administrator ${adminEmail} does not exist yet`, FIX ? null : 'Run: npm run admin:reset  (or npm run db:seed)');
  } else {
    ok(`administrator ${adminEmail} exists (role: ${user.userRoles.map((r) => r.role.name).join(', ') || 'none'})`);
    if (user.status !== 'ACTIVE') fail(`the administrator account is ${user.status}`, 'Run: npm run admin:reset');
    if (await verifyPassword(user.passwordHash, adminPassword)) ok('the password in .env matches the stored password');
    else fail('the password in .env does NOT match the stored password', 'Run: npm run admin:reset  to set it from .env');
  }

  if (FIX && roles > 0) {
    const { createUserRecord } = await import('../src/services/userService.js');
    const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
    const role = await prisma.role.findUniqueOrThrow({ where: { name: 'SUPER_ADMIN' } });
    if (!existing) {
      await createUserRecord({ username: adminEmail.split('@')[0], displayName: 'Administrator', password: adminPassword, roleName: 'SUPER_ADMIN' });
      ok(`created ${adminEmail} as SUPER_ADMIN`);
    } else {
      await prisma.user.update({ where: { id: existing.id }, data: { passwordHash: await hashPassword(adminPassword), status: 'ACTIVE' } });
      await prisma.userRole.deleteMany({ where: { userId: existing.id, roleId: { not: role.id } } });
      await prisma.userRole.upsert({ where: { userId_roleId: { userId: existing.id, roleId: role.id } }, update: {}, create: { userId: existing.id, roleId: role.id } });
      await prisma.session.deleteMany({ where: { userId: existing.id } });
      ok(`reset ${adminEmail}: password from .env, status ACTIVE, role SUPER_ADMIN`);
    }
    failed = false;
  }
}

try {
  fs.mkdirSync(path.resolve(env.STORAGE_DIR), { recursive: true });
  fs.accessSync(path.resolve(env.STORAGE_DIR), fs.constants.W_OK);
  ok(`attachment folder is writable (${env.STORAGE_DIR})`);
} catch {
  fail(`cannot write to STORAGE_DIR (${env.STORAGE_DIR})`, 'Choose a folder the app may write to.');
}

await prisma.$disconnect();
console.log(failed ? '\nFix the items marked \u2718 above, then run this again.\n' : `\nAll good. Sign in at ${env.FRONTEND_ORIGIN} with ${adminEmail}\n`);
process.exit(failed ? 1 : 0);
