const TARGET_TYPES = ['message', 'material', 'user'];
const REASONS = ['spam', 'harassment', 'inappropriate', 'academic_dishonesty', 'privacy', 'other'];
const ACTIONS = ['dismiss', 'resolve', 'hide_message', 'reject_material', 'deactivate_user'];
const NOTE_REQUIRED = ['reject_material', 'deactivate_user'];
const STATUSES = ['open', 'resolved', 'dismissed'];

const isPositiveInt = (v) => Number.isInteger(v) && v > 0;

/**
 * Body: { target_type, target_id (message/material) | assignment_id (user), reason_code, details? }
 * @returns {{ field: string, message: string }[]}
 */
function validateCreateReport(req) {
  const errors = [];
  const { target_type: type, target_id: targetId, assignment_id: assignmentId, reason_code: reason, details } = req.body;
  if (!TARGET_TYPES.includes(type)) {
    errors.push({ field: 'target_type', message: `target_type must be one of: ${TARGET_TYPES.join(', ')}.` });
  } else if (type === 'user' && !isPositiveInt(assignmentId)) {
    errors.push({ field: 'assignment_id', message: 'To report a person, send the assignment_id of your job with them.' });
  } else if (type !== 'user' && !isPositiveInt(targetId)) {
    errors.push({ field: 'target_id', message: 'target_id must be a positive integer.' });
  }
  if (!REASONS.includes(reason)) {
    errors.push({ field: 'reason_code', message: 'Choose a reason.' });
  }
  if (details !== undefined && details !== null && (typeof details !== 'string' || details.length > 1000)) {
    errors.push({ field: 'details', message: 'Details can be at most 1000 characters.' });
  }
  return errors;
}

/**
 * Body: { action, note? }  (a note is required to reject a material or deactivate a user)
 * @returns {{ field: string, message: string }[]}
 */
function validateResolveReport(req) {
  const errors = [];
  const { action, note } = req.body;
  if (!ACTIONS.includes(action)) {
    errors.push({ field: 'action', message: `action must be one of: ${ACTIONS.join(', ')}.` });
  }
  const hasNote = typeof note === 'string' && note.trim() !== '';
  if (NOTE_REQUIRED.includes(action) && !hasNote) {
    errors.push({ field: 'note', message: 'Write a reason for this action.' });
  } else if (note !== undefined && note !== null && (typeof note !== 'string' || note.length > 500)) {
    errors.push({ field: 'note', message: 'The note can be at most 500 characters.' });
  }
  return errors;
}

/** Query: ?status=open|resolved|dismissed (optional) */
function validateReportQuery(req) {
  if (req.query.status !== undefined && !STATUSES.includes(req.query.status)) {
    return [{ field: 'status', message: `status must be one of: ${STATUSES.join(', ')}.` }];
  }
  return [];
}

module.exports = { validateCreateReport, validateResolveReport, validateReportQuery, REASONS, STATUSES };
