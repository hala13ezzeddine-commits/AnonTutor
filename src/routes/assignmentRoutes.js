const express = require('express');
const assignmentController = require('../controllers/assignmentController');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateIdParam } = require('../validators/commonValidators');
const { validateAssignmentStatus } = require('../validators/assignmentValidators');
const chatController = require('../controllers/chatController');
const { validateSendMessage, validateHistoryQuery } = require('../validators/messageValidators');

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
// Chat history (reconnecting clients) and REST fallback for sending
router.get(
  '/:id/messages',
  requireAuth,
  validate(validateIdParam),
  validate(validateHistoryQuery),
  asyncHandler(chatController.getMessages)
);
router.post(
  '/:id/messages',
  participants,
  validate(validateIdParam),
  validate(validateSendMessage),
  asyncHandler(chatController.postMessage)
);

// Live sessions
router.get('/:id/sessions/active', participants, validate(validateIdParam), asyncHandler(chatController.getActiveSession));
router.post('/:id/sessions', participants, validate(validateIdParam), asyncHandler(chatController.startSession));
router.patch('/:id/sessions/active', participants, validate(validateIdParam), asyncHandler(chatController.endSession));

module.exports = router;