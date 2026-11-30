const express = require('express');
const assignmentController = require('../controllers/assignmentController');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateIdParam, validatePositiveIntParam } = require('../validators/commonValidators');
const { uploadChatFile } = require('../config/upload');
const { validateAssignmentStatus } = require('../validators/assignmentValidators');
const chatController = require('../controllers/chatController');
const reviewController = require('../controllers/reviewController');
const { validateReview } = require('../validators/reviewValidators');
const { validateSendMessage, validateHistoryQuery } = require('../validators/messageValidators');

const router = express.Router();
const participants = [requireAuth, requireRole('student', 'tutor')];

router.get('/mine', participants, asyncHandler(assignmentController.listMine));
// Header chat panel ("/conversations" must come before "/:id")
router.get('/conversations', participants, asyncHandler(chatController.listConversations));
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

// Files in the chat: uploaded over HTTP (multer), then announced through Socket.IO
router.post(
  '/:id/messages/files',
  participants,
  validate(validateIdParam),
  uploadChatFile,
  asyncHandler(chatController.postFile)
);
router.get(
  '/:id/messages/:messageId/file',
  requireAuth, // the student and tutor of the job, or an admin (reports)
  validate(validateIdParam),
  validate(validatePositiveIntParam('messageId')),
  asyncHandler(chatController.downloadFile)
);

router.patch('/:id/messages/read', participants, validate(validateIdParam), asyncHandler(chatController.markRead));

// Reviews (after the job is completed)
router.post('/:id/reviews', participants, validate(validateIdParam), validate(validateReview), asyncHandler(reviewController.create));

// Live sessions
router.get('/:id/sessions/active', participants, validate(validateIdParam), asyncHandler(chatController.getActiveSession));
router.post('/:id/sessions', participants, validate(validateIdParam), asyncHandler(chatController.startSession));
router.patch('/:id/sessions/active', participants, validate(validateIdParam), asyncHandler(chatController.endSession));

module.exports = router;