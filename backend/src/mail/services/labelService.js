import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/appError.js';

const MAX_LABELS = 50;

export async function createLabel(userId, { name, color }) {
  if ((await prisma.emailLabel.count({ where: { userId } })) >= MAX_LABELS) {
    throw new AppError(400, 'LABEL_LIMIT', `You can have up to ${MAX_LABELS} labels.`);
  }
  try {
    const label = await prisma.emailLabel.create({ data: { userId, name, color } });
    return { id: label.id, name: label.name, color: label.color, unread: 0 };
  } catch (error) {
    if (error?.code === 'P2002') throw new AppError(409, 'LABEL_EXISTS', 'You already have a label with that name.', { name: ['You already have a label with that name.'] });
    throw error;
  }
}

export async function updateLabel(userId, id, data) {
  const existing = await prisma.emailLabel.findFirst({ where: { id, userId } });
  if (!existing) throw new AppError(404, 'LABEL_NOT_FOUND', 'That label no longer exists.');
  try {
    const label = await prisma.emailLabel.update({ where: { id }, data });
    return { id: label.id, name: label.name, color: label.color };
  } catch (error) {
    if (error?.code === 'P2002') throw new AppError(409, 'LABEL_EXISTS', 'You already have a label with that name.', { name: ['You already have a label with that name.'] });
    throw error;
  }
}

export async function deleteLabel(userId, id) {
  const result = await prisma.emailLabel.deleteMany({ where: { id, userId } });
  if (result.count === 0) throw new AppError(404, 'LABEL_NOT_FOUND', 'That label no longer exists.');
}
