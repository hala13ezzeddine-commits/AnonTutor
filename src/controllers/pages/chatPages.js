const messageService = require('../../services/messageService');
const liveSessionService = require('../../services/liveSessionService');
const assignmentService = require('../../services/assignmentService');
const paymentService = require('../../services/paymentService');

// The chat page: the server renders the history, then public/js/chat.js keeps it live.
async function show(req, res) {
  const assignmentId = Number(req.params.id);

  // Same access rule as the socket "join-assignment" event (student or accepted tutor).
  const assignment = await messageService.getChatAssignment(req.user, assignmentId);
  const myRole = assignmentService.roleInAssignment(req.user, assignment);

  // Opening the chat page counts as reading it
  await messageService.markConversationRead(req.user, assignmentId);
  res.locals.unreadCount = await messageService.unreadCount(req.user);

  const [messages, session, isPaid] = await Promise.all([
    messageService.getMessages(req.user, assignmentId),
    assignment.help_mode === 'live' ? liveSessionService.getActiveSession(req.user, assignmentId) : null,
    paymentService.isPaid(assignment.request_id),
  ]);

  res.render('assignments/chat', {
    title: `Chat · ${assignment.subject_name}`,
    assignment: {
      assignment_id: assignment.assignment_id,
      request_id: assignment.request_id,
      subject_name: assignment.subject_name,
      tutor_name: assignment.tutor_name,
      help_mode: assignment.help_mode,
      live_start: assignment.live_start,
      live_end: assignment.live_end,
      status: assignment.status,
      deadline: assignment.deadline,
      budget: assignment.budget,
    },
    isPaid, // false → the chat is locked until the student pays (demo payment)
    myRole,
    messages,
    session,
    isClosed: assignment.status !== 'accepted',
    pageScripts: ['/js/chat.js'],
  });
}

module.exports = { show };
