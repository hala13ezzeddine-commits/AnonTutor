const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const AppError = require('../utils/AppError');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads', 'requests');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Allowed types → the extension WE choose (never the user's extension)
const ALLOWED_TYPES = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
};
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB (same as the DB CHECK)
const MAX_FILES_PER_REQUEST = 5;

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, crypto.randomUUID() + ALLOWED_TYPES[file.mimetype]),
});

function fileFilter(req, file, cb) {
  if (ALLOWED_TYPES[file.mimetype]) {
    cb(null, true);
  } else {
    cb(AppError.badRequest('Only PDF, PNG, and JPEG files are allowed.'));
  }
}

const uploadRequestFiles = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES_PER_REQUEST },
}).array('files', MAX_FILES_PER_REQUEST);

module.exports = { uploadRequestFiles, UPLOAD_DIR, MAX_FILES_PER_REQUEST };