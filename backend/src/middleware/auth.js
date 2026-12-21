import { AppError } from '../utils/appError.js';
import { toAuthUser } from '../services/authUser.js';
import {
  SESSION_COOKIE,
  clearSessionCookie,
  destroyAllUserSessions,
  destroySession,
  findSessionWithUser,
} from '../services/sessionService.js';

/**
 * Loads the session from the HTTP-only cookie, then re-reads the user's status,
 * roles and permissions from PostgreSQL on every request. Nothing about
 * identity or authority is ever taken from the client.
 */
export async function requireAuth(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) throw new AppError(401, 'UNAUTHENTICATED', 'Please sign in to continue.');

  const session = await findSessionWithUser(token);

  if (!session || session.expiresAt <= new Date()) {
    if (session) await destroySession(token);
    clearSessionCookie(res);
    throw new AppError(401, 'SESSION_EXPIRED', 'Your session has expired. Please sign in again.');
  }

  if (session.user.status !== 'ACTIVE') {
    await destroyAllUserSessions(session.user.id);
    clearSessionCookie(res);
    throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account is not active. Contact your administrator.');
  }

  req.auth = { sessionId: session.id, user: toAuthUser(session.user) };
  next();
}

/** Requires every listed permission. Must run after requireAuth. */
export const requirePermission = (...codes) => (req, _res, next) => {
  const held = new Set(req.auth.user.permissions);
  if (!codes.every((code) => held.has(code))) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to do that.');
  }
  next();
};
