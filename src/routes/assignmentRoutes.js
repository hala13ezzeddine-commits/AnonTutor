const express = require('express');
const assignmentController = require('../controllers/assignmentController');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateIdParam } = require('../validators/commonValidators');
const { validateAssignmentStatus } = require('../validators/assignmentValidators');

const router = express.Router();
const participants = [requireAuth, requireRole('student', 'tutor')];

router.get('/mine', participants, asyncHandler(assignmentController.listMine));
router.get('/:id', requireAuth, validate(validateIdParam), asyncHandler(assignmentController.getOne));
router.patch(
  '/:id/status',
  participants,
  validate(validateIdParam),
  validate(validateAssignmentStatus),
  asyncHandler(assignmentController.changeStatus)
);

module.exports = router;