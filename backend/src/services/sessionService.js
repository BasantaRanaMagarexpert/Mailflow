import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { USER_AUTH_INCLUDE } from './authUser.js';

export const SESSION_COOKIE = 'mf_sid';

// Only an HMAC of the token is stored, so a database leak does not yield usable sessions.
const hashToken = (token) => crypto.createHmac('sha256', env.SESSION_SECRET).update(token).digest('hex');

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: env.NODE_ENV === 'production',
  path: '/',
});

export async function createSession({ userId, rememberMe, ipAddress, userAgent }) {
  const token = crypto.randomBytes(32).toString('base64url');
  const ttlMs = rememberMe ? env.SESSION_REMEMBER_DAYS * 86_400_000 : env.SESSION_TTL_HOURS * 3_600_000;
  const expiresAt = new Date(Date.now() + ttlMs);
  await prisma.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      rememberMe,
      expiresAt,
      ipAddress: ipAddress ?? null,
      userAgent: userAgent ? userAgent.slice(0, 255) : null,
    },
  });
  return { token, ttlMs, rememberMe };
}

export function setSessionCookie(res, { token, ttlMs, rememberMe }) {
  // Remember-me sessions persist across browser restarts; others end with the browser session.
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(), ...(rememberMe ? { maxAge: ttlMs } : {}) });
}

export const clearSessionCookie = (res) => res.clearCookie(SESSION_COOKIE, cookieOptions());

export const findSessionWithUser = (token) =>
  prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: USER_AUTH_INCLUDE } },
  });

export const destroySession = (token) =>
  prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });

export const destroyAllUserSessions = (userId) => prisma.session.deleteMany({ where: { userId } });

export const purgeExpiredSessions = () => prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
