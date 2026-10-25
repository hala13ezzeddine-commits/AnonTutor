const CHANGEABLE_STATUSES = ['accepted', 'declined', 'cancelled','completed'];

function validateCreateAssignment(req) {
  const { tutor_id: tutorId } = req.body;
  if (!Number.isInteger(tutorId) || tutorId <= 0) {
    return [{ field: 'tutor_id', message: 'tutor_id must be a positive integer.' }];
  }
  return [];
}

function validateAssignmentStatus(req) {
  if (!CHANGEABLE_STATUSES.includes(req.body.status)) {
    return [{ field: 'status', message: `status must be one of: ${CHANGEABLE_STATUSES.join(', ')}.` }];
  }
  return [];
}

module.exports = { validateCreateAssignment, validateAssignmentStatus };