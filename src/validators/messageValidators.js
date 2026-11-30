const MAX_MESSAGE_LENGTH = 4000;

// Shared by REST (middleware) and Socket.IO (no middleware there).
// Returns an error message, or null if the body is fine.
function checkMessageBody(body) {
  if (typeof body !== 'string' || body.trim() === '') return 'Message cannot be empty.';
  if (body.length > MAX_MESSAGE_LENGTH) return `Message must be at most ${MAX_MESSAGE_LENGTH} characters.`;
  return null;
}

function validateSendMessage(req) {
  const error = checkMessageBody(req.body.body);
  return error ? [{ field: 'body', message: error }] : [];
}

// Optional ?before=<message_id> for loading older messages.
function validateHistoryQuery(req) {
  if (req.query.before === undefined) return [];
  const before = Number(req.query.before);
  if (!Number.isInteger(before) || before <= 0) {
    return [{ field: 'before', message: 'before must be a positive integer.' }];
  }
  return [];
}

module.exports = { MAX_MESSAGE_LENGTH, checkMessageBody, validateSendMessage, validateHistoryQuery };