const { withTransaction } = require('../config/db');
const statsRepository = require('../repositories/statsRepository');
const userRepository = require('../repositories/userRepository');
const sessionRepository = require('../repositories/sessionRepository');
const messageRepository = require('../repositories/messageRepository');
const auditService = require('./auditService');
const AppError = require('../utils/AppError');

async function getStats() {
  return statsRepository.getDashboardStats();
}

async function listUsers({ role, search }) {
  return userRepository.listForAdmin({ role, search: search ? search.trim() : null });
}

async function setUserActive(admin, userId, { isActive, reason }) {
  if (String(userId) === String(admin.user_id)) {
    throw AppError.forbidden('You cannot change the status of your own account.');
  }
  const target = await userRepository.findById(userId);
  if (!target) throw AppError.notFound('User not found.');

  return withTransaction(async (client) => {
    const updated = await userRepository.setActive({ userId, isActive }, client);
    if (!updated) {
      throw AppError.conflict(`This user is already ${isActive ? 'active' : 'deactivated'}.`);
    }
    if (!isActive) {
      await sessionRepository.deleteForUser(userId, client); // logged out everywhere
    }
    await auditService.recordAdminAction(client, {
      adminId: admin.user_id,
      action: isActive ? 'user.reactivate' : 'user.deactivate',
      entityType: 'user',
      entityId: userId,
      details: { reason: reason ?? null },
    });
    return updated;
  });
}

async function setMessageHidden(admin, messageId, { isHidden, reason }) {
  const message = await messageRepository.findById(messageId);
  if (!message) throw AppError.notFound('Message not found.');

  await withTransaction(async (client) => {
    const changed = await messageRepository.setHidden({ messageId, isHidden }, client);
    if (!changed) {
      throw AppError.conflict(`This message is already ${isHidden ? 'hidden' : 'visible'}.`);
    }
    await auditService.recordAdminAction(client, {
      adminId: admin.user_id,
      action: isHidden ? 'message.hide' : 'message.unhide',
      entityType: 'message',
      entityId: messageId,
      details: { assignment_id: message.assignment_id, reason: reason ?? null },
    });
  });

  return { message_id: message.message_id, assignment_id: message.assignment_id, is_hidden: isHidden };
}

module.exports = { getStats, listUsers, setUserActive, setMessageHidden };