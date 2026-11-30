const { withTransaction } = require('../config/db');
const reportRepository = require('../repositories/reportRepository');
const messageRepository = require('../repositories/messageRepository');
const materialRepository = require('../repositories/materialRepository');
const userRepository = require('../repositories/userRepository');
const sessionRepository = require('../repositories/sessionRepository');
const assignmentService = require('./assignmentService');
const messageService = require('./messageService');
const auditService = require('./auditService');
const AppError = require('../utils/AppError');

const REASONS = ['spam', 'harassment', 'inappropriate', 'academic_dishonesty', 'privacy', 'other'];

// What an admin can do with a report, and which targets each action applies to.
const ACTIONS = {
  dismiss:         { status: 'dismissed', targets: ['message', 'material', 'user'] },
  resolve:         { status: 'resolved',  targets: ['message', 'material', 'user'] }, // handled outside the app
  hide_message:    { status: 'resolved',  targets: ['message'] },
  reject_material: { status: 'resolved',  targets: ['material'] },
  deactivate_user: { status: 'resolved',  targets: ['message', 'material', 'user'] },
};

/**
 * Finds the reported thing and checks the reporter is allowed to report it.
 * Users can only report what they can see: a message in their own chat, a published material,
 * or the other person of one of their jobs (identified by the job, since student IDs are never shown).
 * @returns {Promise<number>} the target_id to store
 */
async function resolveTarget(user, { targetType, targetId, assignmentId }) {
  if (targetType === 'message') {
    const message = await messageRepository.findById(targetId);
    if (!message) throw AppError.notFound('Message not found.');
    await messageService.getChatAssignment(user, message.assignment_id); // must be in that chat
    if (String(message.sender_id) === String(user.user_id)) throw AppError.badRequest("You can't report your own message.");
    return message.message_id;
  }
  if (targetType === 'material') {
    const material = await materialRepository.findById(targetId);
    if (!material || material.status !== 'approved') throw AppError.notFound('Material not found.');
    if (String(material.uploader_id) === String(user.user_id)) throw AppError.badRequest("You can't report your own upload.");
    return material.material_id;
  }
  // targetType === 'user': the other person of the job
  const assignment = await assignmentService.loadAssignment(user, assignmentId);
  const myRole = assignmentService.roleInAssignment(user, assignment);
  if (!myRole) throw AppError.notFound('Assignment not found.');
  return myRole === 'student' ? assignment.tutor_id : assignment.student_id;
}

/**
 * A student or tutor reports a message, a study material, or the other person of a job.
 * @param {object} user - req.user
 * @param {{ targetType, targetId?, assignmentId?, reasonCode, details? }} input
 * @returns {Promise<{ report_id, status, created_at }>} (never echoes who was reported)
 * @throws {AppError} 404 target not visible, 400 own content, 409 already reported
 */
async function createReport(user, { targetType, targetId, assignmentId, reasonCode, details }) {
  const resolvedTargetId = await resolveTarget(user, { targetType, targetId, assignmentId });

  if (await reportRepository.existsOpen({ reporterId: user.user_id, targetType, targetId: resolvedTargetId })) {
    throw AppError.conflict('You already reported this. An admin will look at it soon.');
  }
  return reportRepository.create({
    reporterId: user.user_id,
    targetType,
    targetId: resolvedTargetId,
    reasonCode,
    details: typeof details === 'string' && details.trim() !== '' ? details.trim() : null,
  });
}

/** @returns {Promise<object[]>} reports for the admin page */
async function listReports(status) {
  return reportRepository.list({ status });
}

/** @returns {Promise<number>} open reports (admin badge) */
async function countOpenReports() {
  return reportRepository.countOpen();
}

/**
 * An admin closes a report, optionally acting on the target, all in ONE transaction with the audit row.
 * @param {object} admin - req.user (an admin)
 * @param {number} reportId
 * @param {{ action: keyof ACTIONS, note?: string }} input
 * @returns {Promise<{ report: object, deactivatedUserId: string|null }>}
 *   deactivatedUserId lets the controller close that user's open sockets.
 * @throws {AppError} 404, 409 already handled, 400 action not valid for this target, 403 cannot deactivate an admin
 */
async function resolveReport(admin, reportId, { action, note }) {
  const report = await reportRepository.findById(reportId);
  if (!report) throw AppError.notFound('Report not found.');
  if (report.status !== 'open') throw AppError.conflict('This report was already handled.');

  const rule = ACTIONS[action];
  if (!rule.targets.includes(report.target_type)) {
    throw AppError.badRequest(`"${action}" does not apply to a reported ${report.target_type}.`);
  }
  if (action === 'deactivate_user') {
    if (!report.owner_id) throw AppError.badRequest('There is no user to deactivate for this report.');
    if (report.owner_role === 'admin' || String(report.owner_id) === String(admin.user_id)) {
      throw AppError.forbidden('Admins cannot be deactivated from a report.');
    }
  }
  const cleanNote = typeof note === 'string' && note.trim() !== '' ? note.trim() : null;

  await withTransaction(async (client) => {
    if (action === 'hide_message') {
      await messageRepository.setHidden({ messageId: report.target_id, isHidden: true }, client);
    }
    if (action === 'reject_material') {
      await materialRepository.review({
        materialId: report.target_id,
        fromStatuses: ['pending', 'approved'],
        toStatus: 'rejected',
        reviewerId: admin.user_id,
        note: cleanNote,
      }, client);
    }
    if (action === 'deactivate_user') {
      await userRepository.setActive({ userId: report.owner_id, isActive: false }, client);
      await sessionRepository.deleteForUser(report.owner_id, client);
    }

    const closed = await reportRepository.close({ reportId, status: rule.status, adminId: admin.user_id }, client);
    if (!closed) throw AppError.conflict('This report was just handled by someone else.');

    await auditService.recordAdminAction(client, {
      adminId: admin.user_id,
      action: `report.${action}`,
      entityType: 'report',
      entityId: reportId,
      details: { target_type: report.target_type, target_id: report.target_id, reason: report.reason_code, note: cleanNote },
    });
  });

  return {
    report: await reportRepository.findById(reportId),
    deactivatedUserId: action === 'deactivate_user' ? String(report.owner_id) : null,
  };
}

module.exports = { REASONS, ACTIONS, createReport, listReports, countOpenReports, resolveReport };
