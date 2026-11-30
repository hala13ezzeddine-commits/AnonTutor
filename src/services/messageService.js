const assignmentService = require('./assignmentService');
const messageRepository = require('../repositories/messageRepository');
const AppError = require('../utils/AppError');
const moderationService = require('./moderationService');
const { assertPaid } = require('./paymentGuard');
const path = require('path');
const { checkMessageBody, MAX_MESSAGE_LENGTH } = require('../validators/messageValidators');
const { withTransaction } = require('../config/db');
const { CHAT_UPLOAD_DIR } = require('../config/upload');
const { matchesSignature, deleteFiles, stripImageMetadata } = require('../utils/fileUtils');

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
  await assertPaid(assignment.request_id); // 402 until the student pays

  // Contact details and harmful content are blocked BEFORE saving, so nobody ever sees them.
  await moderationService.assertAllowed(body, { where: 'your message' });

  const message = await messageRepository.create({ assignmentId, senderId: user.user_id, body: body.trim() });
  // Both participants get a notification (header badge + chat panel), whatever page they are on.
  return { message, recipientIds: [assignment.student_id, assignment.tutor_id] };
}

/**
 * Shares a photo or PDF in the chat. The file was already saved on disk by multer (HTTP upload);
 * this checks it, saves the message + file row in ONE transaction, and returns what to broadcast.
 * On any error the file is deleted from disk, so no orphan files are left.
 * @param {object} user - req.user (the student or tutor of the job)
 * @param {number} assignmentId
 * @param {{ path: string, originalName: string, storageKey: string, mimeType: string, sizeBytes: number }|undefined} file
 * @param {string} [caption] - optional text shown with the file (moderated like any message)
 * @returns {Promise<{ message: object, recipientIds: number[] }>}
 * @throws {AppError} 400 no file / wrong content / caption too long or blocked, 403 chat closed, 404 not your job
 */
async function sendFileMessage(user, assignmentId, file, caption = '') {
  try {
    if (!file) throw AppError.badRequest('Choose a photo or PDF to send (field "file").');
    const text = typeof caption === 'string' ? caption.trim() : '';
    if (text.length > MAX_MESSAGE_LENGTH) throw AppError.badRequest(`The caption must be at most ${MAX_MESSAGE_LENGTH} characters.`);

    const assignment = await getChatAssignment(user, assignmentId);
    if (assignment.status !== 'accepted') throw AppError.forbidden('This chat is closed.');
    await assertPaid(assignment.request_id); // 402 until the student pays

    // The browser's file type can be faked: check the file's first bytes (e.g. "%PDF")
    if (!(await matchesSignature(file.path, file.mimeType))) {
      throw AppError.badRequest(`"${file.originalName}" is not a valid ${file.mimeType} file.`);
    }
    if (text) await moderationService.assertAllowed(text, { where: 'your caption' });

    // Remove hidden photo data (GPS location, phone model) before anyone can download it
    const cleanedSize = await stripImageMetadata(file.path, file.mimeType);

    const message = await withTransaction(async (client) => {
      const saved = await messageRepository.create({ assignmentId, senderId: user.user_id, body: text }, client);
      await messageRepository.attachFile({
        messageId: saved.message_id,
        fileName: file.originalName.slice(0, 255),
        storageKey: file.storageKey,
        mimeType: file.mimeType,
        sizeBytes: cleanedSize ?? file.sizeBytes,
      }, client);
      return messageRepository.findPublicById(saved.message_id, client);
    });
    return { message, recipientIds: [assignment.student_id, assignment.tutor_id] };
  } catch (err) {
    if (file) await deleteFiles([file.path]);
    throw err;
  }
}

/**
 * Finds a chat file for download: only the job's student and tutor (and admins, for reports) can get it,
 * and a message hidden by an admin is no longer downloadable for them.
 * @param {object} user
 * @param {number} assignmentId
 * @param {number} messageId
 * @returns {Promise<{ absolutePath: string, fileName: string, mimeType: string }>}
 * @throws {AppError} 404 not found / not your job / hidden
 */
async function getFileForDownload(user, assignmentId, messageId) {
  await assignmentService.loadAssignment(user, assignmentId); // 404 if it isn't your job (admins allowed)
  const file = await messageRepository.findFileForDownload(messageId);
  if (!file || String(file.assignment_id) !== String(assignmentId) || (file.is_hidden && user.role !== 'admin')) {
    throw AppError.notFound('File not found.');
  }
  return { absolutePath: path.join(CHAT_UPLOAD_DIR, file.storage_key), fileName: file.file_name, mimeType: file.mime_type };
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

// Conversations for the header chat panel (pseudonyms only, never IDs of the other person).
async function listConversations(user) {
  return messageRepository.findConversations(user.user_id);
}

// Called when the user opens a conversation: the other person's messages become "read".
async function markConversationRead(user, assignmentId) {
  await getChatAssignment(user, assignmentId);
  return messageRepository.markRead({ assignmentId, userId: user.user_id });
}

// Total unread messages for the badge in the header (admins don't chat, so 0).
async function unreadCount(user) {
  if (user.role === 'admin') return 0;
  return messageRepository.countUnread(user.user_id);
}

module.exports = { getChatAssignment, sendMessage, sendFileMessage, getFileForDownload, getMessages, listConversations, markConversationRead, unreadCount };