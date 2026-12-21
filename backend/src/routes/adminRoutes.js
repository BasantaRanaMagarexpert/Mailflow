import { Router } from 'express';
import * as users from '../controllers/adminUserController.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createUserBody, listUsersQuery } from '../validators/userValidators.js';

export const adminRouter = Router();

adminRouter.use(requireAuth);

adminRouter.get('/users/options', requirePermission('users.create'), users.userOptions);
adminRouter.get('/users', requirePermission('users.read'), validate({ query: listUsersQuery }), users.list);
adminRouter.post('/users', requirePermission('users.create'), validate({ body: createUserBody }), users.create);
