const { withTransaction } = require('../config/db');
const assignmentRepository = require('../repositories/assignmentRepository');
const requestRepository = require('../repositories/requestRepository');
const matchingService = require('./matchingService');
const AppError = require('../utils/AppError');

// The assignment state machine: new status → who may set it, and from which status.
const TRANSITIONS = {
  accepted:  { by: 'tutor',   from: 'offered' },
  declined:  { by: 'tutor',   from: 'offered' },
  cancelled: { by: 'student', from: 'offered' },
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

  if (roleInAssignment(user, assignment) !== rule.by) {
    throw AppError.forbidden(`Only the ${rule.by} can set this status.`);
  }
  if (assignment.status !== rule.from) {
    throw AppError.conflict(`Cannot change an assignment from "${assignment.status}" to "${newStatus}".`);
  }

  if (newStatus === 'accepted') {
    // Two tables must change together → one transaction.
    await withTransaction(async (client) => {
      const accepted = await assignmentRepository.updateStatus(
        { assignmentId, fromStatus: 'offered', toStatus: 'accepted' },
        client
      );
      if (!accepted) throw AppError.conflict('This offer is no longer available.');

      const assigned = await requestRepository.updateStatus(
        { requestId: assignment.request_id, fromStatus: 'open', toStatus: 'assigned' },
        client
      );
      if (!assigned) throw AppError.conflict('This request is no longer open.');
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