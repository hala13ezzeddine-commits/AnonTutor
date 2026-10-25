const { query, pool } = require('../config/db');

// Public fields + where the material belongs. No storage_key, no uploader_id.
const MATERIAL_SELECT = `
  sm.material_id, sm.course_id, c.course_code, c.title AS course_title,
  un.name AS university_name, sm.title, sm.description,
  sm.file_name, sm.mime_type, sm.size_bytes,
  sm.status, sm.review_note, sm.created_at, sm.reviewed_at,
  u.anonymous_name AS uploader_name`;

const MATERIAL_FROM = `
  FROM study_materials sm
  JOIN courses c       ON c.course_id      = sm.course_id
  JOIN universities un ON un.university_id = c.university_id
  JOIN users u         ON u.user_id        = sm.uploader_id`;

async function create({ courseId, uploaderId, title, description, fileName, storageKey, mimeType, sizeBytes }) {
  const result = await query(
    `INSERT INTO study_materials
       (course_id, uploader_id, title, description, file_name, storage_key, mime_type, size_bytes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING material_id`,
    [courseId, uploaderId, title, description, fileName, storageKey, mimeType, sizeBytes]
  );
  return result.rows[0].material_id;
}

// Includes uploader_id and storage_key: for access checks and downloads on the server only.
async function findById(materialId) {
  const result = await query(
    `SELECT ${MATERIAL_SELECT}, sm.uploader_id, sm.storage_key ${MATERIAL_FROM}
      WHERE sm.material_id = $1`,
    [materialId]
  );
  return result.rows[0] || null;
}

async function findApprovedByCourse(courseId) {
  const result = await query(
    `SELECT ${MATERIAL_SELECT} ${MATERIAL_FROM}
      WHERE sm.course_id = $1 AND sm.status = 'approved'
      ORDER BY sm.reviewed_at DESC`,
    [courseId]
  );
  return result.rows;
}

async function findByUploader(uploaderId) {
  const result = await query(
    `SELECT ${MATERIAL_SELECT} ${MATERIAL_FROM}
      WHERE sm.uploader_id = $1
      ORDER BY sm.created_at DESC`,
    [uploaderId]
  );
  return result.rows;
}

// Admin review queue: oldest first, so nothing waits forever.
async function findByStatus(status) {
  const result = await query(
    `SELECT ${MATERIAL_SELECT} ${MATERIAL_FROM}
      WHERE sm.status = $1
      ORDER BY sm.created_at ASC`,
    [status]
  );
  return result.rows;
}

// Guarded update: only if the current status is one of `fromStatuses`.
async function review({ materialId, fromStatuses, toStatus, reviewerId, note }, client = pool) {
  const result = await client.query(
    `UPDATE study_materials
        SET status = $3, reviewer_id = $4, reviewed_at = NOW(), review_note = $5
      WHERE material_id = $1 AND status = ANY($2::text[])`,
    [materialId, fromStatuses, toStatus, reviewerId, note]
  );
  return result.rowCount > 0;
}

module.exports = { create, findById, findApprovedByCourse, findByUploader, findByStatus, review };