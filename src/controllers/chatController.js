const messageService = require('../services/messageService');
const liveSessionService = require('../services/liveSessionService');
const { roomName } = require('../sockets/socketUtils');

async function getMessages(req, res) {
  const before = req.query.before ? Number(req.query.before) : null;
  const messages = await messageService.getMessages(req.user, Number(req.params.id), before);
  res.json({ data: messages });
}

async function postMessage(req, res) {
  const assignmentId = Number(req.params.id);
  const message = await messageService.sendMessage(req.user, assignmentId, req.body.body);
  req.app.get('io').to(roomName(assignmentId)).emit('new-message', message);
  res.status(201).json({ data: message });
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

module.exports = { getMessages, postMessage, getActiveSession, startSession, endSession };