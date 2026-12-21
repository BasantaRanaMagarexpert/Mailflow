import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { homePathFor } from '../config/permissions.js';
import { issueCsrfToken } from '../middleware/csrf.js';
import { USER_AUTH_INCLUDE, toAuthUser } from '../services/authUser.js';
import { recordAudit } from '../services/auditService.js';
import { burnPasswordCheck, verifyPassword } from '../services/passwordService.js';
import {
  SESSION_COOKIE,
  clearSessionCookie,
  createSession,
  destroySession,
  setSessionCookie,
} from '../services/sessionService.js';
import { AppError } from '../utils/appError.js';

export function publicConfig(_req, res) {
  res.json({ mailDomain: env.MAIL_DOMAIN, mailMode: env.MAIL_MODE });
}

export function csrf(req, res) {
  res.json({ csrfToken: issueCsrfToken(req, res) });
}

export async function login(req, res) {
  const { email, password, rememberMe } = req.validated.body;

  const user = await prisma.user.findUnique({ where: { email }, include: USER_AUTH_INCLUDE });
  const passwordOk = user ? await verifyPassword(user.passwordHash, password) : (await burnPasswordCheck(password), false);

  if (!user || !passwordOk) {
    await recordAudit({
      targetUserId: user?.id ?? null,
      action: 'auth.login_failed',
      metadata: { email },
      req,
    });
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  }

  // Checked after the password so account status is only revealed to the account owner.
  if (user.status !== 'ACTIVE') {
    await recordAudit({ actorId: user.id, action: 'auth.login_blocked', metadata: { status: user.status }, req });
    throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account is not active. Contact your administrator.');
  }

  const session = await createSession({
    userId: user.id,
    rememberMe,
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });
  setSessionCookie(res, session);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await recordAudit({ actorId: user.id, action: 'auth.login', req });

  const authUser = toAuthUser(user);
  res.json({ user: authUser, redirectTo: homePathFor(authUser.roles) });
}

export async function logout(req, res) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) await destroySession(token);
  clearSessionCookie(res);
  res.json({ ok: true });
}

export function me(req, res) {
  res.json({ user: req.auth.user, redirectTo: homePathFor(req.auth.user.roles) });
}
