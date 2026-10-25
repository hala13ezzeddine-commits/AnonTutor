const adminService = require('../services/adminService');
const auditService = require('../services/auditService');
const { readPositiveInt } = require('../validators/libraryValidators');

async function getStats(req, res) {
  res.json({ data: await adminService.getStats() });
}

async function listUsers(req, res) {
  const users = await adminService.listUsers({ role: req.query.role, search: req.query.search });
  res.json({ data: users });
}

async function setUserStatus(req, res) {
  const userId = Number(req.params.id);
  const user = await adminService.setUserActive(req.user, userId, {
    isActive: req.body.is_active,
    reason: req.body.reason,
  });

  // Close any open chat connections of a deactivated user right away.
  if (!user.is_active) {
    const sockets = await req.app.get('io').fetchSockets();
    sockets
      .filter((s) => String(s.data.user.user_id) === String(userId))
      .forEach((s) => s.disconnect(true));
  }

  res.json({ data: user });
}

async function setMessageVisibility(req, res) {
  const result = await adminService.setMessageHidden(req.user, Number(req.params.id), {
    isHidden: req.body.is_hidden,
    reason: req.body.reason,
  });
  res.json({ data: result });
}

async function listAuditLog(req, res) {
  const entries = await auditService.listAuditLog({
    entityType: req.query.entity_type,
    limit: readPositiveInt(req.query.limit) ?? 50,
  });
  res.json({ data: entries });
}

module.exports = { getStats, listUsers, setUserStatus, setMessageVisibility, listAuditLog };