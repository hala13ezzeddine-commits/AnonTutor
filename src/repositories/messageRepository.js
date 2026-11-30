const { query, pool } = require('../config/db');

// sender_role/sender_name instead of sender_id: users only ever see pseudonyms and roles.
// A shared file comes as file_name/file_type/file_size (never its storage_key: the client never needs to
// know where files live); has_file is false for plain text messages.
const MESSAGE_SELECT = `
  m.message_id, m.assignment_id,
  CASE WHEN m.sender_id = ra.tutor_id THEN 'tutor' ELSE 'student' END AS sender_role,
  u.anonymous_name AS sender_name,
  m.body, m.sent_at,
  (mf.message_id IS NOT NULL) AS has_file, mf.file_name, mf.mime_type AS file_type, mf.size_bytes AS file_size`;

const MESSAGE_FROM = `
  FROM messages m
  JOIN request_assignments ra ON ra.assignment_id = m.assignment_id
  JOIN users u ON u.user_id = m.sender_id
  LEFT JOIN message_files mf ON mf.message_id = m.message_id`;

// One message as the chat shows it (used right after saving).
async function findPublicById(messageId, client = pool) {
  const result = await client.query(`SELECT ${MESSAGE_SELECT} ${MESSAGE_FROM} WHERE m.message_id = $1`, [messageId]);
  return result.rows[0] || null;
}

async function create({ assignmentId, senderId, body }, client = pool) {
  const result = await client.query(
    'INSERT INTO messages (assignment_id, sender_id, body) VALUES ($1, $2, $3) RETURNING message_id',
    [assignmentId, senderId, body]
  );
  return findPublicById(result.rows[0].message_id, client);
}

// The file of a file message. Call inside the same transaction as create().
async function attachFile({ messageId, fileName, storageKey, mimeType, sizeBytes }, client = pool) {
  await client.query(
    `INSERT INTO message_files (message_id, file_name, storage_key, mime_type, size_bytes)
     VALUES ($1, $2, $3, $4, $5)`,
    [messageId, fileName, storageKey, mimeType, sizeBytes]
  );
}

// For the download route only: includes storage_key, and the message's chat and hidden flag for the access check.
async function findFileForDownload(messageId) {
  const result = await query(
    `SELECT mf.file_name, mf.storage_key, mf.mime_type, m.assignment_id, m.is_hidden
       FROM message_files mf
       JOIN messages m ON m.message_id = mf.message_id
      WHERE mf.message_id = $1`,
    [messageId]
  );
  return result.rows[0] || null;
}
async function findById(messageId) {
  const result = await query(
    'SELECT message_id, assignment_id, sender_id, is_hidden FROM messages WHERE message_id = $1',
    [messageId]
  );
  return result.rows[0] || null;
}

async function setHidden({ messageId, isHidden }, client = pool) {
  const result = await client.query(
    'UPDATE messages SET is_hidden = $2 WHERE message_id = $1 AND is_hidden <> $2',
    [messageId, isHidden]
  );
  return result.rowCount > 0;
}

// Newest `limit` visible messages, optionally only those older than `beforeId`.
async function findByAssignment({ assignmentId, beforeId, limit }) {
  const result = await query(
    `SELECT ${MESSAGE_SELECT}
     ${MESSAGE_FROM}
      WHERE m.assignment_id = $1
        AND m.is_hidden = false
        AND ($2::bigint IS NULL OR m.message_id < $2)
      ORDER BY m.sent_at DESC, m.message_id DESC
      LIMIT $3`,
    [assignmentId, beforeId ?? null, limit]
  );
  return result.rows;
}

// The user's conversations (accepted or completed jobs), newest activity first, each with:
// the other person's pseudonym, the last visible message, and how many messages the user hasn't read.
// LEFT JOIN LATERAL runs the "last message" subquery once per conversation row.
async function findConversations(userId) {
  const result = await query(
    `SELECT ra.assignment_id, ra.request_id, ra.status, r.help_mode, s.name AS subject_name,
            CASE WHEN ra.tutor_id = $1 THEN 'tutor' ELSE 'student' END AS my_role,
            CASE WHEN ra.tutor_id = $1 THEN su.anonymous_name ELSE tu.anonymous_name END AS other_name,
            EXISTS (SELECT 1 FROM payments p WHERE p.request_id = ra.request_id AND p.status = 'paid') AS is_paid,
            lm.body AS last_body, lm.sent_at AS last_sent_at, (lm.sender_id = $1) AS last_is_mine,
            (SELECT COUNT(*) FROM messages um
              WHERE um.assignment_id = ra.assignment_id AND um.sender_id <> $1
                AND um.read_at IS NULL AND um.is_hidden = false)::int AS unread
       FROM request_assignments ra
       JOIN help_requests r ON r.request_id = ra.request_id
       JOIN subjects s      ON s.subject_id = r.subject_id
       JOIN users tu        ON tu.user_id   = ra.tutor_id
       JOIN users su        ON su.user_id   = r.student_id
       LEFT JOIN LATERAL (
         SELECT COALESCE(NULLIF(m.body, ''), '📎 ' || f.file_name) AS body, m.sent_at, m.sender_id
           FROM messages m
           LEFT JOIN message_files f ON f.message_id = m.message_id
          WHERE m.assignment_id = ra.assignment_id AND m.is_hidden = false
          ORDER BY m.sent_at DESC, m.message_id DESC
          LIMIT 1
       ) lm ON true
      WHERE (ra.tutor_id = $1 OR r.student_id = $1)
        AND ra.status IN ('accepted', 'completed')
      ORDER BY COALESCE(lm.sent_at, ra.responded_at, ra.assigned_at) DESC`,
    [userId]
  );
  return result.rows;
}

// Marks the OTHER person's messages in a conversation as read. Returns how many changed.
async function markRead({ assignmentId, userId }) {
  const result = await query(
    `UPDATE messages SET read_at = NOW()
      WHERE assignment_id = $1 AND sender_id <> $2 AND read_at IS NULL`,
    [assignmentId, userId]
  );
  return result.rowCount;
}

// Total unread messages across all of the user's conversations (the badge in the header).
async function countUnread(userId) {
  const result = await query(
    `SELECT COUNT(*)::int AS count
       FROM messages m
       JOIN request_assignments ra ON ra.assignment_id = m.assignment_id
       JOIN help_requests r ON r.request_id = ra.request_id
      WHERE (ra.tutor_id = $1 OR r.student_id = $1)
        AND ra.status IN ('accepted', 'completed')
        AND m.sender_id <> $1 AND m.read_at IS NULL AND m.is_hidden = false`,
    [userId]
  );
  return result.rows[0].count;
}

module.exports = { create, attachFile, findPublicById, findFileForDownload, findByAssignment, findById, setHidden, findConversations, markRead, countUnread };