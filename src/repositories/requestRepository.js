const { query, pool } = require('../config/db');
// Columns we return for a request (written by us, not user input, so it's safe to reuse).
const REQUEST_COLUMNS = `
  r.request_id, r.student_id, r.subject_id, s.name AS subject_name,
  r.description, r.deadline, r.budget, r.help_mode, r.live_start, r.live_end, r.status,
  r.created_at, r.updated_at`;

async function create({ studentId, subjectId, description, deadline, budget, helpMode, liveStart = null, liveEnd = null }) {
  const result = await query(
    `INSERT INTO help_requests (student_id, subject_id, description, deadline, budget, help_mode, live_start, live_end)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING request_id`,
    [studentId, subjectId, description, deadline, budget, helpMode, liveStart, liveEnd]
  );
  return result.rows[0].request_id;
}

async function findById(requestId) {
  const result = await query(
    `SELECT ${REQUEST_COLUMNS}
       FROM help_requests r
       JOIN subjects s ON s.subject_id = r.subject_id
      WHERE r.request_id = $1`,
    [requestId]
  );
  return result.rows[0] || null;
}

async function findByStudent(studentId) {
  const result = await query(
    `SELECT ${REQUEST_COLUMNS},
            (SELECT COUNT(*) FROM request_files f WHERE f.request_id = r.request_id)::int AS file_count
       FROM help_requests r
       JOIN subjects s ON s.subject_id = r.subject_id
      WHERE r.student_id = $1
      ORDER BY r.created_at DESC`,
    [studentId]
  );
  return result.rows;
}

// Changes status only if it is still `fromStatus` (safe if two requests race).
// Changes status only if it is still `fromStatus` (safe if two requests race).
// Pass `client` to run it inside a transaction.
async function updateStatus({ requestId, fromStatus, toStatus }, client = pool) {
  const result = await client.query(
    `UPDATE help_requests
        SET status = $3, updated_at = NOW()
      WHERE request_id = $1 AND status = $2`,
    [requestId, fromStatus, toStatus]
  );
  return result.rowCount > 0;
}

async function expireOverdue() {
  const result = await query(
    `UPDATE help_requests
        SET status = 'expired', updated_at = NOW()
      WHERE status = 'open' AND deadline < NOW()`
  );
  return result.rowCount;
}

module.exports = { create, findById, findByStudent, updateStatus, expireOverdue };