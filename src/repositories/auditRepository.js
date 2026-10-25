const { query, pool } = require('../config/db');

// Always called inside the same transaction as the admin action it records.
async function create({ adminId, action, entityType, entityId, details }, client = pool) {
  await client.query(
    `INSERT INTO audit_log (admin_id, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, $4, $5)`,
    [adminId, action, entityType, entityId, JSON.stringify(details)]
  );
}
// Newest first. Optional filter by entity type ('material', 'user', ...).
async function list({ entityType, limit }) {
  const result = await query(
    `SELECT a.log_id, a.action, a.entity_type, a.entity_id, a.details, a.created_at,
            u.anonymous_name AS admin_name
       FROM audit_log a
       JOIN users u ON u.user_id = a.admin_id
      WHERE ($1::text IS NULL OR a.entity_type = $1)
      ORDER BY a.created_at DESC, a.log_id DESC
      LIMIT $2`,
    [entityType ?? null, limit]
  );
  return result.rows;
}

module.exports = { create, list };