import { Router } from 'express';
import { env } from '../config/env.js';
import { accountRouter } from './accountRoutes.js';
import { adminRouter } from './adminRoutes.js';
import { authRouter } from './authRoutes.js';
import { mailRouter } from './mailRoutes.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', mailMode: env.MAIL_MODE, time: new Date().toISOString() });
});
apiRouter.use('/auth', authRouter);
apiRouter.use('/admin', adminRouter);
apiRouter.use('/account', accountRouter);
apiRouter.use('/mail', mailRouter);
