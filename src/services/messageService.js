const assignmentService = require('./assignmentService');
const messageRepository = require('../repositories/messageRepository');
const AppError = require('../utils/AppError');
const moderationService = require('./moderationService');
const { checkMessageBody } = require('../validators/messageValidators');

const CHAT_STATUSES = ['accepted', 'completed']; // chat exists once the tutor accepts
const PAGE_SIZE = 50;

// The student or tutor of an accepted/completed assignment (used to join the chat room).
async function getChatAssignment(user, assignmentId) {
  const assignment = await assignmentService.loadAssignment(user, assignmentId);
  if (!assignmentService.roleInAssignment(user, assignment)) {
    throw AppError.forbidden('Only the student and tutor of this assignment can chat.');
  }
  if (!CHAT_STATUSES.includes(assignment.status)) {
    throw AppError.forbidden('The chat opens once the tutor accepts.');
  }
  return assignment;
}

async function sendMessage(user, assignmentId, body) {
  const error = checkMessageBody(body);
  if (error) throw AppError.badRequest(error);

  const assignment = await getChatAssignment(user, assignmentId);
  if (assignment.status !== 'accepted') {
    throw AppError.forbidden('This chat is closed.');
  }

  // Contact details and harmful content are blocked BEFORE saving, so nobody ever sees them.
  await moderationService.assertAllowed(body, { where: 'your message' });

  return messageRepository.create({ assignmentId, senderId: user.user_id, body: body.trim() });
}

// History for reconnecting clients. Admins may read it for moderation.
async function getMessages(user, assignmentId, beforeId) {
  const assignment = await assignmentService.loadAssignment(user, assignmentId);
  if (user.role !== 'admin' && !CHAT_STATUSES.includes(assignment.status)) {
    throw AppError.forbidden('The chat opens once the tutor accepts.');
  }

  const rows = await messageRepository.findByAssignment({ assignmentId, beforeId, limit: PAGE_SIZE });
  return rows.reverse(); // oldest first, for display
}

module.exports = { getChatAssignment, sendMessage, getMessages };