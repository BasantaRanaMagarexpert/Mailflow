import { Router } from 'express';
import * as auth from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { loginLimiter } from '../middleware/rateLimiters.js';
import { validate } from '../middleware/validate.js';
import { loginBody } from '../validators/authValidators.js';

export const authRouter = Router();

authRouter.get('/config', auth.publicConfig);
authRouter.get('/csrf', auth.csrf);
authRouter.post('/login', loginLimiter, validate({ body: loginBody }), auth.login);
authRouter.post('/logout', auth.logout);
authRouter.get('/me', requireAuth, auth.me);
