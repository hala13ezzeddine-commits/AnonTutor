const messageService = require('../../services/messageService');
const liveSessionService = require('../../services/liveSessionService');
const assignmentService = require('../../services/assignmentService');

// The chat page: the server renders the history, then public/js/chat.js keeps it live.
async function show(req, res) {
  const assignmentId = Number(req.params.id);

  // Same access rule as the socket "join-assignment" event (student or accepted tutor).
  const assignment = await messageService.getChatAssignment(req.user, assignmentId);
  const myRole = assignmentService.roleInAssignment(req.user, assignment);

  const [messages, session] = await Promise.all([
    messageService.getMessages(req.user, assignmentId),
    assignment.help_mode === 'live' ? liveSessionService.getActiveSession(req.user, assignmentId) : null,
  ]);

  res.render('assignments/chat', {
    title: `Chat · ${assignment.subject_name}`,
    assignment: {
      assignment_id: assignment.assignment_id,
      request_id: assignment.request_id,
      subject_name: assignment.subject_name,
      tutor_name: assignment.tutor_name,
      help_mode: assignment.help_mode,
      status: assignment.status,
      deadline: assignment.deadline,
    },
    myRole,
    messages,
    session,
    isClosed: assignment.status !== 'accepted',
  });
}

module.exports = { show };
