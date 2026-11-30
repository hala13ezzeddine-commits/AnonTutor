const reportService = require('../services/reportService');
const { disconnectUser } = require('../sockets/socketUtils');

// POST /api/reports
async function create(req, res) {
  const report = await reportService.createReport(req.user, {
    targetType: req.body.target_type,
    targetId: req.body.target_id,
    assignmentId: req.body.assignment_id,
    reasonCode: req.body.reason_code,
    details: req.body.details,
  });
  res.status(201).json({ data: report });
}

// GET /api/admin/reports?status=open
async function list(req, res) {
  res.json({ data: await reportService.listReports(req.query.status) });
}

// PATCH /api/admin/reports/:id  { action, note }
async function resolve(req, res) {
  const { report, deactivatedUserId } = await reportService.resolveReport(req.user, Number(req.params.id), {
    action: req.body.action,
    note: req.body.note,
  });
  if (deactivatedUserId) await disconnectUser(req.app.get('io'), deactivatedUserId);
  res.json({ data: report });
}

module.exports = { create, list, resolve };
