import { prisma } from '../config/prisma.js';
import { recordAudit } from '../services/auditService.js';
import { hashPassword, verifyPassword } from '../services/passwordService.js';
import { AppError } from '../utils/appError.js';

export async function updateProfile(req, res) {
  const user = await prisma.user.update({ where: { id: req.auth.user.id }, data: { displayName: req.validated.body.displayName } });
  res.json({ displayName: user.displayName });
}

export async function updateSignature(req, res) {
  const signature = req.validated.body.signature.trim();
  await prisma.user.update({ where: { id: req.auth.user.id }, data: { signature: signature || null } });
  res.json({ signature });
}

export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.validated.body;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.auth.user.id } });

  if (!(await verifyPassword(user.passwordHash, currentPassword))) {
    throw new AppError(400, 'WRONG_PASSWORD', 'Your current password is not correct.', {
      currentPassword: ['Your current password is not correct.'],
    });
  }
  if (currentPassword === newPassword) {
    throw new AppError(400, 'SAME_PASSWORD', 'Choose a password you have not used here.', {
      newPassword: ['Choose a password you have not used here.'],
    });
  }

  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(newPassword) } });
  // Every other device is signed out; this one stays signed in.
  await prisma.session.deleteMany({ where: { userId: user.id, id: { not: req.auth.sessionId } } });
  await recordAudit({ actorId: user.id, targetUserId: user.id, action: 'auth.password_changed', req });
  res.json({ ok: true });
}
