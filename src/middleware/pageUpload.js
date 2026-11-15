const { describeError } = require('./errorHandler');

function pageUpload(uploader, redirectTo) {
  return (req, res, next) => {
    uploader(req, res, (err) => {
      if (!err) return next();
      const { status, message } = describeError(err);
      if (status >= 500) return next(err);
      req.flash('error', message);
      res.redirect(redirectTo(req));
    });
  };
}

module.exports = pageUpload;
