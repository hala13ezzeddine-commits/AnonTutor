const { query } = require('../config/db');

// sender_role/sender_name instead of sender_id: users only ever see pseudonyms and roles.
const MESSAGE_SELECT = `
  m.message_id, m.assignment_id,
  CASE WHEN m.sender_id = ra.tutor_id THEN 'tutor' ELSE 'student' END AS sender_role,
  u.anonymous_name AS sender_name,
  m.body, m.sent_at`;

async function create({ assignmentId, senderId, body }) {
  const result = await query(
    `WITH m AS (
       INSERT INTO messages (assignment_id, sender_id, body)
       VALUES ($1, $2, $3)
       RETURNING *
     )
     SELECT ${MESSAGE_SELECT}
       FROM m
       JOIN request_assignments ra ON ra.assignment_id = m.assignment_id
       JOIN users u ON u.user_id = m.sender_id`,
    [assignmentId, senderId, body]
  );
  return result.rows[0];
}

// Newest `limit` visible messages, optionally only those older than `beforeId`.
async function findByAssignment({ assignmentId, beforeId, limit }) {
  const result = await query(
    `SELECT ${MESSAGE_SELECT}
       FROM messages m
       JOIN request_assignments ra ON ra.assignment_id = m.assignment_id
       JOIN users u ON u.user_id = m.sender_id
      WHERE m.assignment_id = $1
        AND m.is_hidden = false
        AND ($2::bigint IS NULL OR m.message_id < $2)
      ORDER BY m.sent_at DESC, m.message_id DESC
      LIMIT $3`,
    [assignmentId, beforeId ?? null, limit]
  );
  return result.rows;
}

module.exports = { create, findByAssignment };