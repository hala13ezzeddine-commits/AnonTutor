const AppError = require('../utils/AppError');
const messageService = require('../services/messageService');
const liveSessionService = require('../services/liveSessionService');
const { roomName, broadcastMessage, handleEvent, parseAssignmentId, createRateLimiter } = require('./socketUtils');

function registerChatHandlers(io, socket) {
  const checkMessageRate = createRateLimiter(10, 10 * 1000); // 10 messages / 10 s per connection

  // (2) Join the room of an assignment the user belongs to.
  socket.on('join-assignment', handleEvent(socket, async (user, payload) => {
    const assignmentId = parseAssignmentId(payload);
    await messageService.getChatAssignment(user, assignmentId);

    const room = roomName(assignmentId);
    socket.join(room);
    socket.to(room).emit('presence', { assignmentId, anonymous_name: user.anonymous_name, online: true });

    const sockets = await io.in(room).fetchSockets();
    const online = [...new Set(sockets.map((s) => s.data.user.anonymous_name))];
    return { assignmentId, online };
  }));

  // (3) Validate + save + broadcast.
  socket.on('send-message', handleEvent(socket, async (user, payload) => {
    const assignmentId = parseAssignmentId(payload);
    checkMessageRate();
    const result = await messageService.sendMessage(user, assignmentId, payload.body);
    broadcastMessage(io, result);
    return result.message;
  }));

  // Leaving a chat (e.g. closing it in the header panel): stop receiving its live events.
  socket.on('leave-assignment', handleEvent(socket, async (user, payload) => {
    const room = roomName(parseAssignmentId(payload));
    if (socket.rooms.has(room)) {
      socket.leave(room);
      socket.to(room).emit('presence', { assignmentId: Number(payload.assignmentId), anonymous_name: user.anonymous_name, online: false });
    }
    return null;
  }));

  // (4) Typing indicator: only inside a room you joined. Not saved.
  socket.on('typing', handleEvent(socket, async (user, payload) => {
    const assignmentId = parseAssignmentId(payload);
    const room = roomName(assignmentId);
    if (!socket.rooms.has(room)) throw AppError.forbidden('Join the assignment first.');
    socket.to(room).emit('typing', {
      assignmentId,
      anonymous_name: user.anonymous_name,
      isTyping: Boolean(payload.isTyping),
    });
    return null;
  }));

  // (4) Live sessions.
  socket.on('start-session', handleEvent(socket, async (user, payload) => {
    const assignmentId = parseAssignmentId(payload);
    const session = await liveSessionService.startSession(user, assignmentId);
    io.to(roomName(assignmentId)).emit('session-started', session);
    return session;
  }));

  socket.on('end-session', handleEvent(socket, async (user, payload) => {
    const assignmentId = parseAssignmentId(payload);
    const session = await liveSessionService.endSession(user, assignmentId);
    io.to(roomName(assignmentId)).emit('session-ended', session);
    return session;
  }));

  // Presence: tell the rooms this user was in that they went offline.
  socket.on('disconnecting', () => {
    for (const room of socket.rooms) {
      if (room.startsWith('assignment:')) {
        socket.to(room).emit('presence', {
          assignmentId: Number(room.split(':')[1]),
          anonymous_name: socket.data.user.anonymous_name,
          online: false,
        });
      }
    }
  });
}

module.exports = { registerChatHandlers };