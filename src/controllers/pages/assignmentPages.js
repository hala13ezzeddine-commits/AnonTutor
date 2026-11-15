const assignmentService = require('../../services/assignmentService');
const { validateAssignmentStatus } = require('../../validators/assignmentValidators');
const { isUserError, formNumber } = require('../../utils/formUtils');

const SUCCESS_MESSAGES = {
  accepted: 'Offer accepted. You can now chat with the student.',
  declined: 'Offer declined.',
  cancelled: 'Offer withdrawn.',
  completed: 'Marked as completed. Thank you!',
};

async function changeStatus(req, res) {
  const assignmentId = Number(req.params.id);
  const requestId = formNumber(req.body.request_id);
  const backTo = req.user.role === 'student' && Number.isInteger(requestId) && requestId > 0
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

module.exports = { changeStatus };
