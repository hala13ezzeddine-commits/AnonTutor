const AppError = require('./AppError');

function toFieldErrors(errors) {
  const map = {};
  for (const e of errors) {
    if (!map[e.field]) map[e.field] = e.message;
  }
  return map;
}

function isUserError(err) {
  return err instanceof AppError && err.statusCode < 500;
}

function formNumber(value) {
  if (value === undefined || value === '') return undefined;
  const n = Number(value);
  return Number.isNaN(n) ? value : n;
}

function toDatetimeLocal(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromMulterFile(f) {
  return {
    path: f.path,
    originalName: f.originalname,
    storageKey: f.filename,
    mimeType: f.mimetype,
    sizeBytes: f.size,
  };
}

async function handleAction(req, res, redirectTo, action, successMessage) {
  try {
    await action();
    req.flash('success', successMessage);
  } catch (err) {
    if (!isUserError(err)) throw err;
    req.flash('error', err.message);
  }
  res.redirect(redirectTo);
}

module.exports = { toFieldErrors, isUserError, formNumber, toDatetimeLocal, fromMulterFile, handleAction };
