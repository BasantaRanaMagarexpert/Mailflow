import { prisma } from '../config/prisma.js';

/**
 * Writes one audit entry. Pass a Prisma transaction client as `client` to make the
 * entry part of that transaction.
 *
 * In this phase a failed audit write is logged and does not block the request.
 * Phase 4 will make private-content access fail closed: no audit record, no access.
 */
export async function recordAudit(
  { actorId = null, targetUserId = null, action, resourceType = null, resourceId = null, reason = null, metadata, req = null },
  client = prisma,
) {
  try {
    await client.auditLog.create({
      data: {
        actorId,
        targetUserId,
        action,
        resourceType,
        resourceId,
        reason,
        metadata: metadata ?? undefined,
        ipAddress: req?.ip ?? null,
        userAgent: req?.get?.('user-agent')?.slice(0, 255) ?? null,
      },
    });
  } catch (error) {
    console.error(`[audit] could not record "${action}"`, error);
  }
}
