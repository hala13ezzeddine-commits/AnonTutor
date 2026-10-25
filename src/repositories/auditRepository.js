const { pool } = require('../config/db');

// Always called inside the same transaction as the admin action it records.
async function create({ adminId, action, entityType, entityId, details }, client = pool) {
  await client.query(
    `INSERT INTO audit_log (admin_id, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, $4, $5)`,
    [adminId, action, entityType, entityId, JSON.stringify(details)]
  );
}

module.exports = { create };