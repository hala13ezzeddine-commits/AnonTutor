// all errors becom JSON
const AppError = require('../utils/AppError');
const multer = require('multer');
const { deleteFiles } = require('../utils/fileUtils');
// PostgreSQL error codes → safe HTTP responses (backup for rules the DB enforces).
const PG_ERRORS = {
  '23505': [409, 'CONFLICT', 'This value already exists.'],                 // unique_violation
  '23503': [400, 'INVALID_REFERENCE', 'A referenced record does not exist.'], // foreign_key_violation
  '23514': [400, 'VALIDATION_ERROR', 'A value is outside the allowed range.'], // check_violation
  '22P02': [400, 'VALIDATION_ERROR', 'A value has the wrong format.'],       // invalid_text_representation
};
const UPLOAD_ERRORS = {
  LIMIT_FILE_SIZE: 'Each file must be at most 10 MB.',
  LIMIT_FILE_COUNT: 'You can upload at most 5 files at once.',
    LIMIT_UNEXPECTED_FILE: 'Unexpected file field. Use "files" for request files or "file" for study materials.',
};

// Express knows this is an error handler because it has 4 parameters.
// eslint-disable-next-line no-unused-vars
// If the request uploaded files and then failed anywhere, delete those files from disk.
function cleanupUploads(req) {
  const paths = [];
  if (req.file) paths.push(req.file.path);
  if (Array.isArray(req.files)) paths.push(...req.files.map((f) => f.path));
  if (paths.length > 0) deleteFiles(paths); // fire-and-forget; deleteFiles ignores missing files
}
function errorHandler(err, req, res, next) {
  // 1) Errors we threw on purpose
  cleanupUploads(req);
  if (err instanceof AppError) {
    const body = { code: err.code, message: err.message };
    if (err.details) body.details = err.details;
    return res.status(err.statusCode).json({ error: body });
  }
    // 1b) File upload errors from multer (too big, too many, wrong field name)
  if (err instanceof multer.MulterError) {
    const message = UPLOAD_ERRORS[err.code] || 'File upload failed.';
    return res.status(400).json({ error: { code: 'UPLOAD_ERROR', message } });
  }

  // 2) Database constraint errors (the DB's "last line of defense")
  if (err.code && PG_ERRORS[err.code]) {
    const [status, code, message] = PG_ERRORS[err.code];
    return res.status(status).json({ error: { code, message } });
  }

  // 3) Invalid JSON in the request body
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON.' } });
  }

  // 4) Anything else is a bug: log it for us, hide it from the user
  console.error(err);
  return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
}

module.exports = errorHandler;