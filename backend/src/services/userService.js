import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { assignPermissionFor, pickPrimaryRole } from '../config/permissions.js';
import { provisionMailbox } from '../mail/services/mailboxProvisioningService.js';
import { AppError } from '../utils/appError.js';
import { buildAddress } from '../utils/emailIdentity.js';
import { recordAudit } from './auditService.js';
import { hashPassword } from './passwordService.js';

const USER_DTO_INCLUDE = {
  userRoles: { include: { role: true } },
  emailAccount: { include: { mailbox: { include: { storageQuota: true } } } },
};

/** Admin-facing representation. Never includes the password hash. */
export function toUserDto(user) {
  const roles = user.userRoles.map((entry) => entry.role.name);
  const mailbox = user.emailAccount?.mailbox ?? null;
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    status: user.status,
    roles,
    primaryRole: pickPrimaryRole(roles),
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
    mailbox: mailbox && {
      status: mailbox.status,
      provider: mailbox.provider,
      quotaBytes: Number(mailbox.storageQuota?.quotaBytes ?? 0),
      usedBytes: Number(mailbox.storageQuota?.usedBytes ?? 0),
    },
  };
}

export async function getUserDto(id) {
  const user = await prisma.user.findUnique({ where: { id }, include: USER_DTO_INCLUDE });
  return user && toUserDto(user);
}

export async function listUsers({ search, role, status, page, pageSize }) {
  const where = {
    ...(status && { status }),
    ...(role && { userRoles: { some: { role: { name: role } } } }),
    ...(search && {
      OR: [
        { email: { contains: search, mode: 'insensitive' } },
        { displayName: { contains: search, mode: 'insensitive' } },
      ],
    }),
  };
  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      include: USER_DTO_INCLUDE,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { items: users.map(toUserDto), total, page, pageSize };
}

/**
 * Core account creation: application account + mailbox, with rollback if the
 * mailbox cannot be provisioned. Performs NO authorization; callers must.
 *
 *  1. Create the user, address, mailbox (PROVISIONING) and quota in one transaction.
 *  2. Provision the mailbox through the active mail provider.
 *  3. Mark the mailbox ACTIVE only after provisioning succeeds.
 *  4. If provisioning fails, remove the new account so nothing half-created remains.
 */
export async function createUserRecord({ username, displayName, password, roleName, createdById = null }) {
  const address = buildAddress(username, env.MAIL_DOMAIN);
  const quotaBytes = BigInt(env.DEFAULT_MAILBOX_QUOTA_MB) * 1024n * 1024n;

  const role = await prisma.role.findUnique({ where: { name: roleName } });
  if (!role) {
    throw new AppError(500, 'ROLE_MISSING', `Role ${roleName} does not exist. Run "npm run db:seed" first.`);
  }
  const passwordHash = await hashPassword(password);

  let created;
  try {
    created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: address,
          username,
          displayName,
          passwordHash,
          createdById,
          userRoles: { create: { roleId: role.id, assignedById: createdById } },
        },
      });
      const account = await tx.emailAccount.create({ data: { userId: user.id, address } });
      const mailbox = await tx.mailbox.create({
        data: { emailAccountId: account.id, provider: env.MAIL_MODE, status: 'PROVISIONING' },
      });
      await tx.storageQuota.create({ data: { mailboxId: mailbox.id, quotaBytes } });
      return { user, mailbox };
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw new AppError(409, 'USERNAME_TAKEN', `${address} already exists. Choose a different username.`, {
        username: ['That username is already taken.'],
      });
    }
    throw error;
  }

  try {
    const { providerRef } = await provisionMailbox({
      mailboxId: created.mailbox.id,
      userId: created.user.id,
      address,
      displayName,
      quotaBytes,
    });
    await prisma.mailbox.update({ where: { id: created.mailbox.id }, data: { status: 'ACTIVE', providerRef } });
  } catch (error) {
    console.error(`[provisioning] failed for ${address}`, error);
    await prisma.user.delete({ where: { id: created.user.id } }).catch((cleanupError) => {
      console.error(`[provisioning] cleanup failed for ${address}`, cleanupError);
    });
    throw new AppError(
      502,
      'MAILBOX_PROVISIONING_FAILED',
      'The mailbox could not be provisioned, so no account was created. Check the mail-server integration and try again.',
    );
  }

  return getUserDto(created.user.id);
}

/** Authorized creation used by the admin API. Re-checks role assignment in the service layer. */
export async function createUserAsActor(actor, input, req) {
  if (!actor.permissions.includes(assignPermissionFor(input.role))) {
    await recordAudit({
      actorId: actor.id,
      action: 'user.create_denied',
      metadata: { attemptedRole: input.role, username: input.username },
      req,
    });
    throw new AppError(403, 'ROLE_ASSIGNMENT_FORBIDDEN', `You are not allowed to create ${input.role} accounts.`);
  }

  try {
    const user = await createUserRecord({
      username: input.username,
      displayName: input.displayName,
      password: input.password,
      roleName: input.role,
      createdById: actor.id,
    });
    await recordAudit({
      actorId: actor.id,
      targetUserId: user.id,
      action: 'user.create',
      resourceType: 'User',
      resourceId: user.id,
      metadata: { role: input.role, address: user.email, mailMode: env.MAIL_MODE },
      req,
    });
    return user;
  } catch (error) {
    if (error instanceof AppError && error.code === 'MAILBOX_PROVISIONING_FAILED') {
      await recordAudit({
        actorId: actor.id,
        action: 'user.create_failed',
        metadata: { role: input.role, username: input.username, reason: error.code },
        req,
      });
    }
    throw error;
  }
}
