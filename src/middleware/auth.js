const authService = require('../services/authService');
const AppError = require('../utils/AppError');

// Ensures the request comes from a logged-in, active user and attaches it as req.user.
async function requireAuth(req, res, next) {
  try {
    if (!req.session || !req.session.userId) {
      throw AppError.unauthorized();
    }
    req.user = await authService.getCurrentUser(req.session.userId);
    next();
  } catch (err) {
    next(err);
  }
}

// Ensures req.user has one of the allowed roles. Must run AFTER requireAuth.
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(AppError.forbidden());
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
