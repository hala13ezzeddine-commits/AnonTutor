const { withTransaction } = require('../config/db');
const assignmentRepository = require('../repositories/assignmentRepository');
const requestRepository = require('../repositories/requestRepository');
const matchingService = require('./matchingService');
const AppError = require('../utils/AppError');
const paymentRepository = require('../repositories/paymentRepository');
const { assertPaid } = require('./paymentGuard');

// The assignment state machine: new status → who may set it, and from which status.
const TRANSITIONS = {
  accepted:  { by: 'tutor',   from: 'offered' },
  declined:  { by: 'tutor',   from: 'offered' },
  cancelled: { by: 'student', from: 'offered' },
  completed: { by: ['student', 'tutor'], from: 'accepted' }, // either side can confirm the work is done
};

// Is this user the tutor or the student of the assignment? (null = neither)
function roleInAssignment(user, assignment) {
  if (String(assignment.tutor_id) === String(user.user_id)) return 'tutor';
  if (String(assignment.student_id) === String(user.user_id)) return 'student';
  return null;
}

// Never reveal the student's id to anyone.
function toResponse(assignment) {
  // eslint-disable-next-line no-unused-vars
  const { student_id, ...rest } = assignment;
  return rest;
}

async function loadAssignment(user, assignmentId) {
  const assignment = await assignmentRepository.findById(assignmentId);
  if (!assignment || (user.role !== 'admin' && !roleInAssignment(user, assignment))) {
    throw AppError.notFound('Assignment not found.');
  }
  return assignment;
}

async function getAssignment(user, assignmentId) {
  return toResponse(await loadAssignment(user, assignmentId));
}

async function offerToTutor(user, requestId, tutorId) {
  // Reuses matching: checks the student owns the request, it is open, and scores tutors.
  const { matches } = await matchingService.findMatchingTutors(user, requestId);
  if (!matches.some((m) => String(m.tutor_id) === String(tutorId))) {
    throw AppError.conflict('This tutor is not an eligible match for this request.');
  }

  let assignmentId;
  try {
    assignmentId = await assignmentRepository.create({ requestId, tutorId });
  } catch (err) {
    if (err.code === '23505') {
      throw AppError.conflict('This request already has an active offer. Wait for a reply or withdraw it first.');
    }
    throw err;
  }
  return getAssignment(user, assignmentId);
}

async function listMyAssignments(user) {
  const rows = user.role === 'tutor'
    ? await assignmentRepository.findForTutor(user.user_id)
    : await assignmentRepository.findForStudent(user.user_id);
  return rows.map(toResponse);
}

async function changeStatus(user, assignmentId, newStatus) {
  const assignment = await loadAssignment(user, assignmentId);
  const rule = TRANSITIONS[newStatus];

  const allowedRoles = [].concat(rule.by); // "tutor" or ["student", "tutor"]
  if (!allowedRoles.includes(roleInAssignment(user, assignment))) {
    throw AppError.forbidden(`Only the ${allowedRoles.join(' or ')} can set this status.`);
  }
  if (assignment.status !== rule.from) {
    throw AppError.conflict(`Cannot change an assignment from "${assignment.status}" to "${newStatus}".`);
  }
  // A tutor can't accept two live sessions at the same time
  if (newStatus === 'accepted' && assignment.help_mode === 'live'
      && await assignmentRepository.hasLiveConflict({ tutorId: assignment.tutor_id, requestId: assignment.request_id })) {
    throw AppError.conflict('You already have a live session at that time.');
  }
  // A job can only be completed once it is paid (the payout to the tutor comes from that payment)
  if (newStatus === 'completed') await assertPaid(assignment.request_id, 'Completing the job');

    // Each entry: the assignment change + the request change that must happen with it.
  const REQUEST_CHANGE = {
    accepted:  { from: 'open',     to: 'assigned' },
    completed: { from: 'assigned', to: 'completed' },
  };
  const requestChange = REQUEST_CHANGE[newStatus];

  if (requestChange) {
    // Two tables must change together → one transaction.
    await withTransaction(async (client) => {
      const changed = await assignmentRepository.updateStatus(
        { assignmentId, fromStatus: rule.from, toStatus: newStatus },
        client
      );
      if (!changed) throw AppError.conflict('This assignment was just changed by someone else.');

      const requestUpdated = await requestRepository.updateStatus(
        { requestId: assignment.request_id, fromStatus: requestChange.from, toStatus: requestChange.to },
        client
      );
      if (!requestUpdated) throw AppError.conflict('The request is not in the expected state.');

      // Completed → the tutor's payout (payment - platform fee) is created in the SAME transaction
      if (newStatus === 'completed') {
        const payout = await paymentRepository.createPayoutForRequest(assignment.request_id, assignment.tutor_id, client);
        if (!payout) throw new AppError(402, 'PAYMENT_REQUIRED', 'Completing the job opens once the student has paid for this request.');
      }
    });
  } else {
    // Only one table changes → no transaction needed.
    const changed = await assignmentRepository.updateStatus({
      assignmentId,
      fromStatus: rule.from,
      toStatus: newStatus,
    });
    if (!changed) throw AppError.conflict('This offer is no longer available.');
  }
    

  return getAssignment(user, assignmentId);
}

module.exports = {
  offerToTutor,
  getAssignment,
  listMyAssignments,
  changeStatus,
  loadAssignment,
  roleInAssignment,
};