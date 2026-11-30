const assignmentService = require('../../services/assignmentService');
const reviewService = require('../../services/reviewService');
const { validateReview } = require('../../validators/reviewValidators');
const { validateAssignmentStatus } = require('../../validators/assignmentValidators');
const { isUserError, formNumber, handleAction } = require('../../utils/formUtils');

const SUCCESS_MESSAGES = {
  accepted: 'Offer accepted. You can now chat with the student.',
  declined: 'Offer declined.',
  cancelled: 'Offer withdrawn.',
  completed: 'Marked as completed. Thank you!',
};

async function changeStatus(req, res) {
  const assignmentId = Number(req.params.id);
  const requestId = formNumber(req.body.request_id);
  // Back to the request page (built from a NUMBER only, so it can never point to another website),
  // except after declining: the tutor can no longer see that request.
  const backTo = Number.isInteger(requestId) && requestId > 0 && req.body.status !== 'declined'
    ? `/requests/${requestId}`
    : '/dashboard';

  const errors = validateAssignmentStatus(req);
  if (errors.length > 0) {
    req.flash('error', errors[0].message);
    return res.redirect(backTo);
  }
  try {
    await assignmentService.changeStatus(req.user, assignmentId, req.body.status);
    req.flash('success', SUCCESS_MESSAGES[req.body.status]);
  } catch (err) {
    if (!isUserError(err)) throw err;
    req.flash('error', err.message);
  }
  res.redirect(backTo);
}

// POST /assignments/:id/reviews (form on the request page of a completed job)
async function addReview(req, res) {
  const requestId = formNumber(req.body.request_id);
  const backTo = Number.isInteger(requestId) && requestId > 0 ? `/requests/${requestId}` : '/dashboard';
  const body = { rating: formNumber(req.body.rating), comment: req.body.comment };

  const errors = validateReview({ body }); // same validator as POST /api/assignments/:id/reviews
  if (errors.length > 0) {
    req.flash('error', errors[0].message);
    return res.redirect(backTo);
  }
  await handleAction(req, res, backTo,
    () => reviewService.submitReview(req.user, Number(req.params.id), body),
    'Thanks for your review!');
}

module.exports = { changeStatus, addReview };
