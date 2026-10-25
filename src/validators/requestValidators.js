const { isValidMoney } = require('./commonValidators');

const HELP_MODES = ['async', 'live'];
const MIN_LEAD_MINUTES = 30;   // deadline at least 30 minutes from now
const MAX_DAYS_AHEAD = 90;     // and at most 90 days ahead

function validateCreateRequest(req) {
  const errors = [];
  const {
    subject_id: subjectId,
    description,
    deadline,
    budget,
    help_mode: helpMode,
  } = req.body;

  if (!Number.isInteger(subjectId) || subjectId <= 0) {
    errors.push({ field: 'subject_id', message: 'subject_id must be a positive integer.' });
  }

  if (typeof description !== 'string' || description.trim().length < 10) {
    errors.push({ field: 'description', message: 'Description must be at least 10 characters.' });
  } else if (description.length > 5000) {
    errors.push({ field: 'description', message: 'Description must be at most 5000 characters.' });
  }

  const deadlineMs = typeof deadline === 'string' ? Date.parse(deadline) : NaN;
  if (Number.isNaN(deadlineMs)) {
    errors.push({ field: 'deadline', message: 'deadline must be a date like "2026-11-05T18:00:00+02:00".' });
  } else {
    const now = Date.now();
    if (deadlineMs < now + MIN_LEAD_MINUTES * 60 * 1000) {
      errors.push({ field: 'deadline', message: `Deadline must be at least ${MIN_LEAD_MINUTES} minutes from now.` });
    } else if (deadlineMs > now + MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000) {
      errors.push({ field: 'deadline', message: `Deadline must be within ${MAX_DAYS_AHEAD} days.` });
    }
  }

  if (!isValidMoney(budget, 10000)) {
    errors.push({ field: 'budget', message: 'Budget must be a positive amount up to 10000, with at most 2 decimals.' });
  }

  if (!HELP_MODES.includes(helpMode)) {
    errors.push({ field: 'help_mode', message: 'help_mode must be "async" or "live".' });
  }

  return errors;
}

function validateStatusChange(req) {
  if (req.body.status !== 'cancelled') {
    return [{ field: 'status', message: 'You can only change a request\'s status to "cancelled".' }];
  }
  return [];
}

module.exports = { validateCreateRequest, validateStatusChange };