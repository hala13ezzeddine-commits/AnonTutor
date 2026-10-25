const { Server } = require('socket.io');
const { sessionMiddleware } = require('../config/session');
const authService = require('../services/authService');
const { registerChatHandlers } = require('./chatHandlers');

function initSockets(httpServer) {
  const io = new Server(httpServer);

  // (1) Reuse the Express session: the handshake carries the same login cookie.
  io.engine.use(sessionMiddleware);

  // Reject connections that are not logged in.
  io.use(async (socket, next) => {
    const userId = socket.request.session?.userId;
    if (!userId) return next(new Error('UNAUTHORIZED'));
    try {
      socket.data.user = await authService.getCurrentUser(userId);
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => registerChatHandlers(io, socket));
  return io;
}

module.exports = { initSockets };