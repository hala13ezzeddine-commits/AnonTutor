const assignmentService = require('./assignmentService');
const liveSessionRepository = require('../repositories/liveSessionRepository');
const AppError = require('../utils/AppError');
const { assertPaid } = require('./paymentGuard');

// Live sessions: only participants of an ACCEPTED assignment on a LIVE request.
async function loadLiveAssignment(user, assignmentId) {
  const assignment = await assignmentService.loadAssignment(user, assignmentId);
  if (!assignmentService.roleInAssignment(user, assignment)) {
    throw AppError.forbidden('Only the student and tutor of this assignment can run live sessions.');
  }
  if (assignment.status !== 'accepted') {
    throw AppError.conflict('Live sessions are only possible on an accepted assignment.');
  }
  if (assignment.help_mode !== 'live') {
    throw AppError.conflict('This request is async, not live.');
  }
  return assignment;
}

async function startSession(user, assignmentId) {
  const assignment = await loadLiveAssignment(user, assignmentId);
  await assertPaid(assignment.request_id, 'The live session'); // pay before the session

  try {
    return await liveSessionRepository.create(assignmentId);
  } catch (err) {
    if (err.code === '23505') throw AppError.conflict('A live session is already running.');
    throw err;
  }
}

async function endSession(user, assignmentId) {
  await loadLiveAssignment(user, assignmentId);
  const session = await liveSessionRepository.endActive(assignmentId);
  if (!session) throw AppError.conflict('No live session is running.');
  return session;
}

async function getActiveSession(user, assignmentId) {
  const assignment = await assignmentService.loadAssignment(user, assignmentId);
  if (!assignmentService.roleInAssignment(user, assignment)) {
    throw AppError.forbidden('Only the student and tutor of this assignment can see live sessions.');
  }
  return liveSessionRepository.findActive(assignmentId);
}

module.exports = { startSession, endSession, getActiveSession };