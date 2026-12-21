import { attachmentLimits, copyAttachments, getAttachmentDownload, removePendingAttachment, uploadAttachment } from '../mail/services/attachmentService.js';
import { createLabel, deleteLabel, updateLabel } from '../mail/services/labelService.js';
import { bulkAction, emptyTrash, getMessage, getSummary, listMessages, saveDraft, sendMessage } from '../mail/services/mailService.js';
import { getNotifications, markNotificationsSeen } from '../mail/services/notificationService.js';

export const summary = async (req, res) => res.json(await getSummary(req.mailbox, req.auth.user));

export const list = async (req, res) => res.json(await listMessages(req.mailbox.id, req.validated.query));

export const read = async (req, res) => res.json({ message: await getMessage(req.mailbox.id, req.validated.params.id) });

export const draft = async (req, res) =>
  res.json({ message: await saveDraft(req.mailbox, req.auth.user, req.validated.body) });

export const send = async (req, res) =>
  res.status(201).json(await sendMessage(req.mailbox, req.auth.user, req.validated.body));

export const bulk = async (req, res) => res.json(await bulkAction(req.mailbox, req.auth.user, req.validated.body));

export const clearTrash = async (req, res) => res.json(await emptyTrash(req.mailbox));

// ----- Labels -----
export const labelCreate = async (req, res) => res.status(201).json({ label: await createLabel(req.auth.user.id, req.validated.body) });
export const labelUpdate = async (req, res) =>
  res.json({ label: await updateLabel(req.auth.user.id, req.validated.params.id, req.validated.body) });
export const labelDelete = async (req, res) => {
  await deleteLabel(req.auth.user.id, req.validated.params.id);
  res.json({ ok: true });
};

// ----- Attachments -----
export const attachmentUpload = async (req, res) =>
  res.status(201).json({ attachment: await uploadAttachment(req.mailbox, req.file) });

export const attachmentRemove = async (req, res) => {
  await removePendingAttachment(req.mailbox, req.validated.params.id);
  res.json({ ok: true });
};

export const attachmentCopy = async (req, res) =>
  res.status(201).json({ attachments: await copyAttachments(req.mailbox, req.validated.body.attachmentIds) });

export const attachmentLimitsInfo = (_req, res) => res.json(attachmentLimits);

export async function attachmentDownload(req, res) {
  const { stream, filename, sizeBytes } = await getAttachmentDownload(req.mailbox, req.validated.params.id);
  res.setHeader('Content-Type', 'application/octet-stream'); // always a download, never rendered
  res.setHeader('Content-Length', sizeBytes);
  res.setHeader('Content-Disposition', `attachment; filename="download"; filename*=UTF-8''${encodeURIComponent(filename)}`);
  res.setHeader('Cache-Control', 'private, no-store');
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

// ----- Notifications -----
export const notifications = async (req, res) => res.json(await getNotifications(req.mailbox, req.auth.user.id));
export const notificationsSeen = async (req, res) => {
  await markNotificationsSeen(req.auth.user.id);
  res.json({ ok: true });
};
