const { isValidMoney } = require('./commonValidators');

const HELP_MODES = ['async', 'live'];
const MIN_LEAD_MINUTES = 30;   // deadline at least 30 minutes from now
const MAX_DAYS_AHEAD = 90;     // and at most 90 days ahead
const MIN_SESSION_MINUTES = 30; // live sessions: 30 minutes to 4 hours, on one day
const MAX_SESSION_MINUTES = 240;

// Checks a date-time string is in [now + 30 min, now + 90 days]. Returns an error message or ''.
function checkFutureDate(ms, label) {
  const now = Date.now();
  if (ms < now + MIN_LEAD_MINUTES * 60 * 1000) return `${label} must be at least ${MIN_LEAD_MINUTES} minutes from now.`;
  if (ms > now + MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000) return `${label} must be within ${MAX_DAYS_AHEAD} days.`;
  return '';
}

function validateCreateRequest(req) {
  const errors = [];
  const {
    subject_id: subjectId,
    description,
    deadline,
    budget,
    help_mode: helpMode,
    session_start: sessionStart,
    session_end: sessionEnd,
  } = req.body;

  if (!Number.isInteger(subjectId) || subjectId <= 0) {
    errors.push({ field: 'subject_id', message: 'subject_id must be a positive integer.' });
  }

  if (typeof description !== 'string' || description.trim().length < 10) {
    errors.push({ field: 'description', message: 'Description must be at least 10 characters.' });
  } else if (description.length > 5000) {
    errors.push({ field: 'description', message: 'Description must be at most 5000 characters.' });
  }

  if (helpMode === 'live') {
    // Live = a scheduled session: session_start and session_end (the deadline is set to the start).
    const startMs = typeof sessionStart === 'string' ? Date.parse(sessionStart) : NaN;
    const endMs = typeof sessionEnd === 'string' ? Date.parse(sessionEnd) : NaN;
    if (Number.isNaN(startMs)) {
      errors.push({ field: 'session_start', message: 'Choose when the live session starts.' });
    } else if (checkFutureDate(startMs, 'The session')) {
      errors.push({ field: 'session_start', message: checkFutureDate(startMs, 'The session') });
    }
    if (Number.isNaN(endMs)) {
      errors.push({ field: 'session_end', message: 'Choose when the live session ends.' });
    } else if (!Number.isNaN(startMs)) {
      const minutes = (endMs - startMs) / 60000;
      if (minutes < MIN_SESSION_MINUTES) {
        errors.push({ field: 'session_end', message: `The session must last at least ${MIN_SESSION_MINUTES} minutes (and end after it starts).` });
      } else if (minutes > MAX_SESSION_MINUTES) {
        errors.push({ field: 'session_end', message: `The session can last at most ${MAX_SESSION_MINUTES / 60} hours.` });
      } else if (new Date(startMs).toDateString() !== new Date(endMs).toDateString()) {
        errors.push({ field: 'session_end', message: 'The session must start and end on the same day.' });
      }
    }
  } else {
    const deadlineMs = typeof deadline === 'string' ? Date.parse(deadline) : NaN;
    if (Number.isNaN(deadlineMs)) {
      errors.push({ field: 'deadline', message: 'deadline must be a date like "2026-11-05T18:00:00+02:00".' });
    } else if (checkFutureDate(deadlineMs, 'Deadline')) {
      errors.push({ field: 'deadline', message: checkFutureDate(deadlineMs, 'Deadline') });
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