const { query, pool } = require('../config/db');

// Written by us (not user input), reused so every query returns the same shape.
const ASSIGNMENT_COLUMNS = `
  ra.assignment_id, ra.request_id, ra.tutor_id, u.anonymous_name AS tutor_name,
  ra.status, ra.assigned_at, ra.responded_at,
  r.student_id, r.status AS request_status, s.name AS subject_name,
  r.description, r.deadline, r.budget, r.help_mode, r.live_start, r.live_end`;

const FROM_ASSIGNMENTS = `
  FROM request_assignments ra
  JOIN help_requests r ON r.request_id = ra.request_id
  JOIN subjects s      ON s.subject_id = r.subject_id
  JOIN users u         ON u.user_id    = ra.tutor_id`;

async function create({ requestId, tutorId }) {
  const result = await query(
    `INSERT INTO request_assignments (request_id, tutor_id)
     VALUES ($1, $2)
     RETURNING assignment_id`,
    [requestId, tutorId]
  );
  return result.rows[0].assignment_id;
}

async function findById(assignmentId) {
  const result = await query(
    `SELECT ${ASSIGNMENT_COLUMNS} ${FROM_ASSIGNMENTS} WHERE ra.assignment_id = $1`,
    [assignmentId]
  );
  return result.rows[0] || null;
}

async function findForTutor(tutorId) {
  const result = await query(
    `SELECT ${ASSIGNMENT_COLUMNS} ${FROM_ASSIGNMENTS}
      WHERE ra.tutor_id = $1
      ORDER BY ra.assigned_at DESC`,
    [tutorId]
  );
  return result.rows;
}

async function findForStudent(studentId) {
  const result = await query(
    `SELECT ${ASSIGNMENT_COLUMNS} ${FROM_ASSIGNMENTS}
      WHERE r.student_id = $1
      ORDER BY ra.assigned_at DESC`,
    [studentId]
  );
  return result.rows;
}

// Guarded update: only changes the row if it is still `fromStatus`.
async function updateStatus({ assignmentId, fromStatus, toStatus }, client = pool) {
  const result = await client.query(
    `UPDATE request_assignments
        SET status = $3, responded_at = NOW()
      WHERE assignment_id = $1 AND status = $2`,
    [assignmentId, fromStatus, toStatus]
  );
  return result.rowCount > 0;
}

// When a request is cancelled, any pending offer on it is cancelled too.
async function cancelOpenOffers(requestId, client = pool) {
  await client.query(
    `UPDATE request_assignments
        SET status = 'cancelled', responded_at = NOW()
      WHERE request_id = $1 AND status = 'offered'`,
    [requestId]
  );
}

// Does this tutor have an offer/job on this request? (Used to let them view it.)
async function existsActiveForTutor({ requestId, tutorId }) {
  const result = await query(
    `SELECT 1 FROM request_assignments
      WHERE request_id = $1 AND tutor_id = $2
        AND status IN ('offered', 'accepted', 'completed')
      LIMIT 1`,
    [requestId, tutorId]
  );
  return result.rowCount > 0;
}

// Does this tutor already have an ACCEPTED live session overlapping the slot of this request?
async function hasLiveConflict({ tutorId, requestId }) {
  const result = await query(
    `SELECT 1
       FROM help_requests target
       JOIN request_assignments ra ON ra.tutor_id = $1 AND ra.status = 'accepted'
       JOIN help_requests other ON other.request_id = ra.request_id AND other.help_mode = 'live'
      WHERE target.request_id = $2 AND target.help_mode = 'live' AND other.request_id <> target.request_id
        AND other.live_start < target.live_end AND other.live_end > target.live_start
      LIMIT 1`,
    [tutorId, requestId]
  );
  return result.rowCount > 0;
}

// Every completed job (admin payments page), newest first, with the student's pseudonym
async function findCompleted() {
  const result = await query(
    `SELECT ${ASSIGNMENT_COLUMNS}, st.anonymous_name AS student_name
     ${FROM_ASSIGNMENTS}
     JOIN users st ON st.user_id = r.student_id
     WHERE ra.status = 'completed'
     ORDER BY ra.responded_at DESC NULLS LAST`
  );
  return result.rows;
}

module.exports = {
  findCompleted,
  hasLiveConflict,
  create,
  findById,
  findForTutor,
  findForStudent,
  updateStatus,
  cancelOpenOffers,
  existsActiveForTutor,
};