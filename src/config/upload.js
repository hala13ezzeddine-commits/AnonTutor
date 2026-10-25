const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const AppError = require('../utils/AppError');

const UPLOAD_ROOT = path.join(__dirname, '..', '..', 'uploads');
const REQUEST_UPLOAD_DIR = path.join(UPLOAD_ROOT, 'requests');
const MATERIAL_UPLOAD_DIR = path.join(UPLOAD_ROOT, 'materials');
fs.mkdirSync(REQUEST_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(MATERIAL_UPLOAD_DIR, { recursive: true });

// Allowed types → the extension WE choose (never the user's extension)
const ALLOWED_TYPES = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
};
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB (same as the DB CHECK)
const MAX_FILES_PER_REQUEST = 5;

function fileFilter(req, file, cb) {
  if (ALLOWED_TYPES[file.mimetype]) {
    cb(null, true);
  } else {
    cb(AppError.badRequest('Only PDF, PNG, and JPEG files are allowed.'));
  }
}

// Same safety rules for every upload; only the folder and the file count change.
function createUploader(directory, maxFiles) {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, directory),
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + ALLOWED_TYPES[file.mimetype]),
  });
  return multer({ storage, fileFilter, limits: { fileSize: MAX_FILE_SIZE, files: maxFiles } });
}

const uploadRequestFiles = createUploader(REQUEST_UPLOAD_DIR, MAX_FILES_PER_REQUEST)
  .array('files', MAX_FILES_PER_REQUEST);
const uploadMaterialFile = createUploader(MATERIAL_UPLOAD_DIR, 1).single('file');

module.exports = {
  uploadRequestFiles,
  uploadMaterialFile,
  UPLOAD_DIR: REQUEST_UPLOAD_DIR, // kept so requestService.js keeps working unchanged
  MATERIAL_UPLOAD_DIR,
  MAX_FILES_PER_REQUEST,
};