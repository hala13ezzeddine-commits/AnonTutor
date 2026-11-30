const { query, pool } = require('../config/db');

// A report points to a message, a material or a user (target_type + target_id), so there is no single
// foreign key. These LEFT JOINs pick the right table for each row and find the "owner" behind the target:
// the message's sender, the material's uploader, or the reported user.
const REPORT_SELECT = `
  SELECT rp.report_id, rp.target_type, rp.target_id, rp.reason_code, rp.details, rp.status,
         rp.created_at, rp.resolved_at,
         reporter.anonymous_name AS reporter_name,
         resolver.anonymous_name AS resolved_by_name,
         m.body AS message_body, mfile.file_name AS message_file_name, m.assignment_id AS message_assignment_id, m.is_hidden AS message_hidden,
         sm.title AS material_title, sm.status AS material_status,
         owner.user_id AS owner_id, owner.anonymous_name AS owner_name,
         owner.role AS owner_role, owner.is_active AS owner_active
    FROM reports rp
    JOIN users reporter ON reporter.user_id = rp.reporter_id
    LEFT JOIN users resolver ON resolver.user_id = rp.resolved_by
    LEFT JOIN messages m ON rp.target_type = 'message' AND m.message_id = rp.target_id
    LEFT JOIN message_files mfile ON mfile.message_id = m.message_id
    LEFT JOIN study_materials sm ON rp.target_type = 'material' AND sm.material_id = rp.target_id
    LEFT JOIN users owner ON owner.user_id = CASE rp.target_type
                                               WHEN 'message' THEN m.sender_id
                                               WHEN 'material' THEN sm.uploader_id
                                               ELSE rp.target_id END`;

/**
 * @param {{ reporterId, targetType: 'message'|'material'|'user', targetId, reasonCode: string, details: string|null }} report
 * @returns {Promise<{ report_id, status, created_at }>}
 */
async function create({ reporterId, targetType, targetId, reasonCode, details }) {
  const result = await query(
    `INSERT INTO reports (reporter_id, target_type, target_id, reason_code, details)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING report_id, status, created_at`,
    [reporterId, targetType, targetId, reasonCode, details]
  );
  return result.rows[0];
}

/**
 * Has this user already reported this target, and is that report still open?
 * @returns {Promise<boolean>}
 */
async function existsOpen({ reporterId, targetType, targetId }) {
  const result = await query(
    `SELECT 1 FROM reports
      WHERE reporter_id = $1 AND target_type = $2 AND target_id = $3 AND status = 'open'
      LIMIT 1`,
    [reporterId, targetType, targetId]
  );
  return result.rowCount > 0;
}

/**
 * One report with its target details (admin only).
 * @param {number} reportId
 * @returns {Promise<object|null>}
 */
async function findById(reportId) {
  const result = await query(`${REPORT_SELECT} WHERE rp.report_id = $1`, [reportId]);
  return result.rows[0] || null;
}

/**
 * Reports for the admin page, newest first, optionally filtered by status.
 * @param {{ status?: 'open'|'resolved'|'dismissed' }} filter
 * @returns {Promise<object[]>}
 */
async function list({ status }) {
  const result = await query(
    `${REPORT_SELECT}
      WHERE ($1::text IS NULL OR rp.status = $1)
      ORDER BY rp.created_at DESC
      LIMIT 100`,
    [status ?? null]
  );
  return result.rows;
}

/**
 * Closes an OPEN report (guarded update). Run inside the transaction of the admin's action.
 * @param {{ reportId: number, status: 'resolved'|'dismissed', adminId }} change
 * @param {import('pg').PoolClient} [client]
 * @returns {Promise<boolean>} false if the report was not open anymore
 */
async function close({ reportId, status, adminId }, client = pool) {
  const result = await client.query(
    `UPDATE reports SET status = $2, resolved_by = $3, resolved_at = NOW()
      WHERE report_id = $1 AND status = 'open'`,
    [reportId, status, adminId]
  );
  return result.rowCount > 0;
}

/** @returns {Promise<number>} how many reports are waiting for an admin */
async function countOpen() {
  const result = await query("SELECT COUNT(*)::int AS count FROM reports WHERE status = 'open'");
  return result.rows[0].count;
}

module.exports = { create, existsOpen, findById, list, close, countOpen };
