import { Router } from 'express';
import * as account from '../controllers/accountController.js';
import { requireAuth } from '../middleware/auth.js';
import { sensitiveLimiter } from '../middleware/rateLimiters.js';
import { validate } from '../middleware/validate.js';
import { passwordBody, profileBody, signatureBody } from '../validators/accountValidators.js';

export const accountRouter = Router();

accountRouter.use(requireAuth);
accountRouter.patch('/profile', validate({ body: profileBody }), account.updateProfile);
accountRouter.put('/signature', validate({ body: signatureBody }), account.updateSignature);
accountRouter.post('/password', sensitiveLimiter, validate({ body: passwordBody }), account.changePassword);
