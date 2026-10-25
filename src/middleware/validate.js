const AppError = require('../utils/AppError');

// Takes a validator function (req) => [{ field, message }, ...]
// and returns middleware that rejects the request with 400 if there are errors.
module.exports = (validator) => (req, res, next) => {
  const errors = validator(req);
  if (errors.length > 0) {
    return next(AppError.badRequest(errors[0].message, errors));
  }
  next();
};