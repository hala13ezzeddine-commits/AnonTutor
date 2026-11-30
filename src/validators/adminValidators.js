const { readPositiveInt } = require('./libraryValidators');

const ROLES = ['student', 'tutor', 'admin'];
const ENTITY_TYPES = ['university', 'course', 'subject', 'material', 'user', 'message', 'report', 'payout'];

// A reason is required when doing something serious (deactivate, hide).
function checkReason(errors, reason, required) {
  if (reason === undefined || reason === null || reason === '') {
    if (required) errors.push({ field: 'reason', message: 'reason is required for this action.' });
    return;
  }
  if (typeof reason !== 'string' || reason.trim() === '' || reason.length > 500) {
    errors.push({ field: 'reason', message: 'reason must be 1-500 characters.' });
  }
}

function validateUserListQuery(req) {
  const errors = [];
  const { role, search } = req.query;
  if (role !== undefined && !ROLES.includes(role)) {
    errors.push({ field: 'role', message: `role must be one of: ${ROLES.join(', ')}.` });
  }
  if (search !== undefined && search.length > 100) {
    errors.push({ field: 'search', message: 'search must be at most 100 characters.' });
  }
  return errors;
}

function validateUserStatus(req) {
  const errors = [];
  const { is_active: isActive, reason } = req.body;
  if (typeof isActive !== 'boolean') {
    errors.push({ field: 'is_active', message: 'is_active must be true or false.' });
  }
  checkReason(errors, reason, isActive === false);
  return errors;
}

function validateMessageVisibility(req) {
  const errors = [];
  const { is_hidden: isHidden, reason } = req.body;
  if (typeof isHidden !== 'boolean') {
    errors.push({ field: 'is_hidden', message: 'is_hidden must be true or false.' });
  }
  checkReason(errors, reason, isHidden === true);
  return errors;
}

function validateAuditQuery(req) {
  const errors = [];
  const { entity_type: entityType, limit } = req.query;
  if (entityType !== undefined && !ENTITY_TYPES.includes(entityType)) {
    errors.push({ field: 'entity_type', message: `entity_type must be one of: ${ENTITY_TYPES.join(', ')}.` });
  }
  if (limit !== undefined) {
    const n = readPositiveInt(limit);
    if (n === null || n > 200) errors.push({ field: 'limit', message: 'limit must be 1-200.' });
  }
  return errors;
}

module.exports = { validateUserListQuery, validateUserStatus, validateMessageVisibility, validateAuditQuery };