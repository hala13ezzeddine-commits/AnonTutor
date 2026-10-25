const authService = require('../services/authService');

// Runs before every page: makes the current user and flash message available to all templates.
async function pageLocals(req, res, next) {
  try {
    // Defaults so templates can always use these names.
    res.locals.currentUser = null;
    res.locals.errors = {};
    res.locals.values = {};

    // Flash: read once, then delete, so it shows exactly once.
    res.locals.flash = req.session.flash || null;
    delete req.session.flash;
    req.flash = (type, message) => {
      req.session.flash = { type, message };
    };

    if (req.session.userId) {
      try {
        res.locals.currentUser = await authService.getCurrentUser(req.session.userId);
      } catch {
        res.locals.currentUser = null; // deactivated or deleted: treat as logged out
      }
    }
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = pageLocals;