const AppError = require('../utils/AppError');
const authService = require('../services/authService');

const roomName = (assignmentId) => `assignment:${assignmentId}`;
// Every connection also joins its user's own room, so notifications reach the user on ANY page.
const userRoom = (userId) => `user:${userId}`;

// Sends a saved message to the chat room (open chats) and to both participants' user rooms
// (header badge + chat panel). Used by the socket handler and the REST controller.
function broadcastMessage(io, { message, recipientIds }) {
  io.to(roomName(message.assignment_id)).emit('new-message', message);
  io.to(recipientIds.map(userRoom)).emit('chat-notify', message);
}

function toSocketError(err) {
  if (err instanceof AppError) return { code: err.code, message: err.message };
  console.error(err);
  return { code: 'INTERNAL_ERROR', message: 'Something went wrong.' };
}

function handleEvent(socket, handler) {
  return async (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      const user = await authService.getCurrentUser(socket.data.user.user_id);
      const data = await handler(user, payload || {});
      reply({ data });
    } catch (err) {
      reply({ error: toSocketError(err) });
    }
  };
}

function parseAssignmentId(payload) {
  const id = Number(payload.assignmentId);
  if (!Number.isInteger(id) || id <= 0) {
    throw AppError.badRequest('assignmentId must be a positive integer.');
  }
  return id;
}

function createRateLimiter(max, windowMs) {
  const times = [];
  return () => {
    const now = Date.now();
    while (times.length > 0 && now - times[0] > windowMs) times.shift();
    if (times.length >= max) {
      throw new AppError(429, 'RATE_LIMITED', 'You are sending messages too fast. Slow down.');
    }
    times.push(now);
  };
}

module.exports = { roomName, userRoom, broadcastMessage, handleEvent, parseAssignmentId, createRateLimiter };

// Close every open socket of one user (used when an admin deactivates them).
async function disconnectUser(io, userId) {
  const sockets = await io.fetchSockets();
  sockets
    .filter((s) => String(s.data.user.user_id) === String(userId))
    .forEach((s) => s.disconnect(true));
}

module.exports.disconnectUser = disconnectUser;
