import rateLimit from 'express-rate-limit';
import { AppError } from '../utils/appError.js';

const handler = (message) => (_req, _res, next) => next(new AppError(429, 'RATE_LIMITED', message));

export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: handler('Too many requests. Please slow down.'),
});

// Keyed by IP + attempted email so one noisy address cannot lock out others.
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${req.ip}|${String(req.body?.email ?? '').trim().toLowerCase()}`,
  handler: handler('Too many sign-in attempts. Try again in 15 minutes.'),
});

// Per signed-in person, so one account cannot flood the system with outgoing mail.
export const sendLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => req.auth?.user?.id ?? req.ip,
  handler: handler('You have sent a lot of messages. Try again later.'),
});

export const sensitiveLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => req.auth?.user?.id ?? req.ip,
  handler: handler('Too many attempts. Try again in 15 minutes.'),
});
