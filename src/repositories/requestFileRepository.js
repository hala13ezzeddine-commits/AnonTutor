const { query } = require('../config/db');

async function countByRequest(requestId) {
  const result = await query(
    'SELECT COUNT(*)::int AS count FROM request_files WHERE request_id = $1',
    [requestId]
  );
  return result.rows[0].count;
}

// Inserts several files in ONE statement, so either all are saved or none.
async function createMany(requestId, files) {
  const values = [];
  const rows = files.map((file, i) => {
    const base = i * 5;
    values.push(requestId, file.fileName, file.storageKey, file.mimeType, file.sizeBytes);
    return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`;
  });

  await query(
    `INSERT INTO request_files (request_id, file_name, storage_key, mime_type, size_bytes)
     VALUES ${rows.join(', ')}`,
    values
  );
}

// Public file info: NO storage_key (the client never needs to know where files live).
async function findByRequest(requestId) {
  const result = await query(
    `SELECT file_id, file_name, mime_type, size_bytes, uploaded_at
       FROM request_files
      WHERE request_id = $1
      ORDER BY uploaded_at`,
    [requestId]
  );
  return result.rows;
}

// Includes storage_key: only for the download code on the server.
async function findForDownload({ fileId, requestId }) {
  const result = await query(
    `SELECT file_id, file_name, storage_key, mime_type
       FROM request_files
      WHERE file_id = $1 AND request_id = $2`,
    [fileId, requestId]
  );
  return result.rows[0] || null;
}

module.exports = { countByRequest, createMany, findByRequest, findForDownload };