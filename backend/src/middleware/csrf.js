import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { AppError } from '../utils/appError.js';

// Double-submit CSRF protection layered on SameSite=Lax cookies and an Origin check.
// The token lives in an HTTP-only cookie; the SPA reads it from GET /api/auth/csrf
// and echoes it in the X-CSRF-Token header on every state-changing request.

export const CSRF_COOKIE = 'mf_csrf';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const sameToken = (a, b) => {
  const left = Buffer.from(String(a ?? ''));
  const right = Buffer.from(String(b ?? ''));
  return left.length > 0 && left.length === right.length && crypto.timingSafeEqual(left, right);
};

export function issueCsrfToken(req, res) {
  const token = req.cookies?.[CSRF_COOKIE] || crypto.randomBytes(32).toString('base64url');
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
  });
  return token;
}

export function csrfProtection(req, _res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  const origin = req.get('origin');
  if (origin && origin !== env.FRONTEND_ORIGIN) {
    throw new AppError(403, 'CSRF_ORIGIN', 'Request origin is not allowed.');
  }
  if (!sameToken(req.cookies?.[CSRF_COOKIE], req.get('x-csrf-token'))) {
    throw new AppError(403, 'CSRF_INVALID', 'Security token missing or expired. Please try again.');
  }
  next();
}
