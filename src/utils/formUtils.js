const AppError = require('./AppError');

// Validator output [{ field, message }, ...] → { field: message } (first message per field).
function toFieldErrors(errors) {
  const map = {};
  for (const e of errors) {
    if (!map[e.field]) map[e.field] = e.message;
  }
  return map;
}

// Errors caused by the user's input (4xx) are shown on the form; others go to the error page.
function isUserError(err) {
  return err instanceof AppError && err.statusCode < 500;
}

module.exports = { toFieldErrors, isUserError };