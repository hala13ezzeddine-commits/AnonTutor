const AppError = require('../utils/AppError');

// Runs only if no route matched: turn it into a JSON 404 instead of Express's HTML page(cannot get api)
module.exports = (req, res, next) => {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found.`));
};