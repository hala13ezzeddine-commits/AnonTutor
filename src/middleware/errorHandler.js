const multer = require('multer');
const AppError = require('../utils/AppError');
const { deleteFiles } = require('../utils/fileUtils');

const PG_ERRORS = {
  '23505': [409, 'CONFLICT', 'This value already exists.'],
  '23503': [400, 'INVALID_REFERENCE', 'A referenced record does not exist.'],
  '23514': [400, 'VALIDATION_ERROR', 'A value is outside the allowed range.'],
  '22P02': [400, 'VALIDATION_ERROR', 'A value has the wrong format.'],
};

const UPLOAD_ERRORS = {
  LIMIT_FILE_SIZE: 'Each file must be at most 10 MB.',
  LIMIT_FILE_COUNT: 'You can upload at most 5 files at once.',
  LIMIT_UNEXPECTED_FILE: 'Unexpected file field. Use "files" for request files or "file" for study materials.',
};

function cleanupUploads(req) {
  const paths = [];
  if (req.file) paths.push(req.file.path);
  if (Array.isArray(req.files)) paths.push(...req.files.map((f) => f.path));
  if (paths.length > 0) deleteFiles(paths);
}

function describeError(err) {
  if (err instanceof AppError) {
    return { status: err.statusCode, code: err.code, message: err.message, details: err.details };
  }
  if (err instanceof multer.MulterError) {
    return { status: 400, code: 'UPLOAD_ERROR', message: UPLOAD_ERRORS[err.code] || 'File upload failed.' };
  }
  if (err.code && PG_ERRORS[err.code]) {
    const [status, code, message] = PG_ERRORS[err.code];
    return { status, code, message };
  }
  if (err.type === 'entity.parse.failed') {
    return { status: 400, code: 'INVALID_JSON', message: 'Request body is not valid JSON.' };
  }
  console.error(err);
  return { status: 500, code: 'INTERNAL_ERROR', message: 'Something went wrong.' };
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  cleanupUploads(req);
  const { status, code, message, details } = describeError(err);

  if (req.originalUrl.startsWith('/api')) {
    const body = { code, message };
    if (details) body.details = details;
    return res.status(status).json({ error: body });
  }

  if (status === 401) return res.redirect('/login');
  return res.status(status).render('error', { title: 'Error', status, message });
}

module.exports = errorHandler;
module.exports.describeError = describeError;
