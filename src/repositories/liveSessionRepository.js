const { query } = require('../config/db');

const SESSION_COLUMNS = 'session_id, assignment_id, started_at, ended_at, status';

async function create(assignmentId) {
  const result = await query(
    `INSERT INTO live_sessions (assignment_id) VALUES ($1) RETURNING ${SESSION_COLUMNS}`,
    [assignmentId]
  );
  return result.rows[0];
}

async function findActive(assignmentId) {
  const result = await query(
    `SELECT ${SESSION_COLUMNS} FROM live_sessions WHERE assignment_id = $1 AND status = 'active'`,
    [assignmentId]
  );
  return result.rows[0] || null;
}

// Ends the running session (if any) and returns it.
async function endActive(assignmentId) {
  const result = await query(
    `UPDATE live_sessions
        SET status = 'ended', ended_at = NOW()
      WHERE assignment_id = $1 AND status = 'active'
      RETURNING ${SESSION_COLUMNS}`,
    [assignmentId]
  );
  return result.rows[0] || null;
}

module.exports = { create, findActive, endActive };