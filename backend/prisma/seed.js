// Development seed: permissions, roles, the administrator and demo accounts.
//
//   npm run db:seed
//
// Safe to run repeatedly. In development it also resets the passwords of the
// accounts it manages. In production it only creates the administrator if
// missing and never creates demo accounts.

import { DEFAULT_ROLE_PERMISSIONS, PERMISSIONS, ROLE_META } from '../src/config/permissions.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/config/prisma.js';
import { hashPassword } from '../src/services/passwordService.js';
import { createUserRecord } from '../src/services/userService.js';
import { isAddressInDomain, normalizeEmail } from '../src/utils/emailIdentity.js';
import { passwordSchema } from '../src/validators/common.js';

const isProduction = env.NODE_ENV === 'production';

function fail(message) {
  console.error(`\nSeed failed: ${message}\n`);
  process.exit(1);
}

async function seedRolesAndPermissions() {
  for (const permission of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code: permission.code },
      update: { category: permission.category, description: permission.description },
      create: permission,
    });
  }

  const permissionRows = await prisma.permission.findMany();
  const idByCode = new Map(permissionRows.map((row) => [row.code, row.id]));

  for (const [name, meta] of Object.entries(ROLE_META)) {
    const role = await prisma.role.upsert({
      where: { name },
      update: { description: meta.description, rank: meta.rank },
      create: { name, description: meta.description, rank: meta.rank },
    });
    // Adds missing grants but never removes grants changed later through the admin UI.
    await prisma.rolePermission.createMany({
      data: DEFAULT_ROLE_PERMISSIONS[name].map((code) => ({ roleId: role.id, permissionId: idByCode.get(code) })),
      skipDuplicates: true,
    });
  }
  console.log(`Roles and permissions ready (${PERMISSIONS.length} permissions).`);
}

async function ensureAccount({ email, displayName, password, roleName, resetExisting }) {
  const username = email.split('@')[0];
  const existing = await prisma.user.findUnique({ where: { email } });

  if (!existing) {
    await createUserRecord({ username, displayName, password, roleName });
    console.log(`  created  ${email}  (${roleName})`);
    return;
  }
  if (!resetExisting) {
    console.log(`  exists   ${email}  (left unchanged)`);
    return;
  }

  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  await prisma.user.update({
    where: { id: existing.id },
    data: { passwordHash: await hashPassword(password), status: 'ACTIVE', displayName },
  });
  await prisma.userRole.deleteMany({ where: { userId: existing.id, roleId: { not: role.id } } });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: existing.id, roleId: role.id } },
    update: {},
    create: { userId: existing.id, roleId: role.id },
  });
  console.log(`  updated  ${email}  (${roleName}, password reset)`);
}

async function main() {
  const adminEmail = normalizeEmail(process.env.SEED_ADMIN_EMAIL || `admin@${env.MAIL_DOMAIN}`);
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;

  if (!isAddressInDomain(adminEmail, env.MAIL_DOMAIN)) {
    fail(
      `SEED_ADMIN_EMAIL is "${adminEmail}" but MAIL_DOMAIN is "${env.MAIL_DOMAIN}". ` +
        `Every MailFlow account must end with @${env.MAIL_DOMAIN}. Fix the email or change MAIL_DOMAIN in backend/.env.`,
    );
  }
  if (!adminPassword) fail('SEED_ADMIN_PASSWORD is not set in backend/.env.');
  const strength = passwordSchema.safeParse(adminPassword);
  if (!strength.success) fail(`SEED_ADMIN_PASSWORD is too weak: ${strength.error.issues[0].message}`);

  await seedRolesAndPermissions();

  console.log('Accounts:');
  await ensureAccount({
    email: adminEmail,
    displayName: 'Administrator',
    password: adminPassword,
    roleName: 'SUPER_ADMIN',
    resetExisting: !isProduction,
  });

  if (!isProduction) {
    // DEMO CREDENTIALS. Development only. Never created in production.
    await ensureAccount({
      email: `basanta@${env.MAIL_DOMAIN}`,
      displayName: 'Basanta',
      password: 'UserDemo123!',
      roleName: 'USER',
      resetExisting: true,
    });
    await ensureAccount({
      email: `support@${env.MAIL_DOMAIN}`,
      displayName: 'Support Team',
      password: 'SupportDemo123!',
      roleName: 'SUPPORT',
      resetExisting: true,
    });
    console.log('\nDemo accounts (basanta@, support@) use published demo passwords. Development only.');
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
