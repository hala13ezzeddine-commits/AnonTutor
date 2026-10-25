const auditRepository = require('../repositories/auditRepository');

// Record an admin action. Pass the transaction `client` so the log and the action
// are saved together (or not at all).
async function recordAdminAction(client, { adminId, action, entityType, entityId, details = {} }) {
  await auditRepository.create({ adminId, action, entityType, entityId, details }, client);
}

module.exports = { recordAdminAction };