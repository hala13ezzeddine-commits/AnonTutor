const messageService = require('../services/messageService');
const liveSessionService = require('../services/liveSessionService');
const { roomName, broadcastMessage } = require('../sockets/socketUtils');

async function getMessages(req, res) {
  const before = req.query.before ? Number(req.query.before) : null;
  const messages = await messageService.getMessages(req.user, Number(req.params.id), before);
  res.json({ data: messages });
}

async function postMessage(req, res) {
  const assignmentId = Number(req.params.id);
  const result = await messageService.sendMessage(req.user, assignmentId, req.body.body);
  broadcastMessage(req.app.get('io'), result);
  res.status(201).json({ data: result.message });
}

// POST /api/assignments/:id/messages/files (multipart: "file" + optional "caption").
// HTTP carries the file; Socket.IO only announces the new message to both people.
async function postFile(req, res) {
  const file = req.file && {
    path: req.file.path,
    originalName: req.file.originalname,
    storageKey: req.file.filename,
    mimeType: req.file.mimetype,
    sizeBytes: req.file.size,
  };
  const result = await messageService.sendFileMessage(req.user, Number(req.params.id), file, req.body.caption);
  broadcastMessage(req.app.get('io'), result);
  res.status(201).json({ data: result.message });
}

// GET /api/assignments/:id/messages/:messageId/file[?download=1]
// Shown in the browser (image preview, PDF viewer) unless ?download=1 asks for a download.
async function downloadFile(req, res) {
  const { absolutePath, fileName, mimeType } = await messageService.getFileForDownload(
    req.user, Number(req.params.id), Number(req.params.messageId)
  );
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'private, max-age=3600');
  if (req.query.download === '1') return res.download(absolutePath, fileName);
  res.type(mimeType);
  res.set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  return res.sendFile(absolutePath);
}

async function getActiveSession(req, res) {
  const session = await liveSessionService.getActiveSession(req.user, Number(req.params.id));
  res.json({ data: session });
}

async function startSession(req, res) {
  const assignmentId = Number(req.params.id);
  const session = await liveSessionService.startSession(req.user, assignmentId);
  req.app.get('io').to(roomName(assignmentId)).emit('session-started', session);
  res.status(201).json({ data: session });
}

async function endSession(req, res) {
  const assignmentId = Number(req.params.id);
  const session = await liveSessionService.endSession(req.user, assignmentId);
  req.app.get('io').to(roomName(assignmentId)).emit('session-ended', session);
  res.json({ data: session });
}

// GET /api/assignments/conversations: the header chat panel's list + total unread
async function listConversations(req, res) {
  const conversations = await messageService.listConversations(req.user);
  const unread = conversations.reduce((sum, c) => sum + c.unread, 0);
  res.json({ data: { conversations, unread } });
}

// PATCH /api/assignments/:id/messages/read
async function markRead(req, res) {
  const marked = await messageService.markConversationRead(req.user, Number(req.params.id));
  const unread = await messageService.unreadCount(req.user);
  res.json({ data: { marked, unread } });
}

module.exports = { getMessages, postMessage, postFile, downloadFile, getActiveSession, startSession, endSession, listConversations, markRead };