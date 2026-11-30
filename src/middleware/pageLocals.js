const authService = require('../services/authService');
const messageService = require('../services/messageService');
const reportService = require('../services/reportService');

// Runs before every page: makes the current user and flash message available to all templates.
async function pageLocals(req, res, next) {
  try {
    // Defaults so templates can always use these names.
    res.locals.currentUser = null;
    res.locals.unreadCount = 0;
    res.locals.openReports = 0;
    res.locals.currentPath = req.path; // highlights the active link in the navbar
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
      // Starting value for the chat badge in the header (live updates come through Socket.IO)
      if (res.locals.currentUser) {
        res.locals.unreadCount = await messageService.unreadCount(res.locals.currentUser);
        // Admins see how many reports are waiting, next to "Reports" in the navbar
        if (res.locals.currentUser.role === 'admin') res.locals.openReports = await reportService.countOpenReports();
      }
    }
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = pageLocals;