import { Router } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import * as mail from '../controllers/mailController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireMailbox } from '../middleware/mailbox.js';
import { sendLimiter } from '../middleware/rateLimiters.js';
import { validate } from '../middleware/validate.js';
import {
  bulkBody, copyAttachmentsBody, draftBody, idParams, labelBody, labelUpdateBody, listQuery, sendBody,
} from '../validators/mailValidators.js';

export const mailRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_ATTACHMENT_MB * 1024 * 1024, files: 1 },
});

mailRouter.use(requireAuth, requireMailbox);

mailRouter.get('/summary', mail.summary);
mailRouter.get('/messages', validate({ query: listQuery }), mail.list);
mailRouter.get('/messages/:id', validate({ params: idParams }), mail.read);
mailRouter.post('/messages/send', sendLimiter, validate({ body: sendBody }), mail.send);
mailRouter.post('/messages/draft', validate({ body: draftBody }), mail.draft);
mailRouter.post('/messages/bulk', validate({ body: bulkBody }), mail.bulk);
mailRouter.post('/trash/empty', mail.clearTrash);

mailRouter.post('/labels', validate({ body: labelBody }), mail.labelCreate);
mailRouter.patch('/labels/:id', validate({ params: idParams, body: labelUpdateBody }), mail.labelUpdate);
mailRouter.delete('/labels/:id', validate({ params: idParams }), mail.labelDelete);

mailRouter.get('/attachments/limits', mail.attachmentLimitsInfo);
mailRouter.post('/attachments', upload.single('file'), mail.attachmentUpload);
mailRouter.post('/attachments/copy', validate({ body: copyAttachmentsBody }), mail.attachmentCopy);
mailRouter.get('/attachments/:id/download', validate({ params: idParams }), mail.attachmentDownload);
mailRouter.delete('/attachments/:id', validate({ params: idParams }), mail.attachmentRemove);

mailRouter.get('/notifications', mail.notifications);
mailRouter.post('/notifications/seen', mail.notificationsSeen);
