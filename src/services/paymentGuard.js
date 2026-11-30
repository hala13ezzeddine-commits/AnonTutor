// "No chat before payment": one small check used by the chat, the live sessions and job completion.
// (Kept apart from paymentService to avoid a circular require with assignmentService.)
const paymentRepository = require('../repositories/paymentRepository');
const AppError = require('../utils/AppError');

/**
 * @param {number|string} requestId
 * @param {string} [what] - what is locked, for the message
 * @throws {AppError} 402 PAYMENT_REQUIRED when the student has not paid for this request yet
 */
async function assertPaid(requestId, what = 'The chat') {
  if (!(await paymentRepository.isPaid(requestId))) {
    throw new AppError(402, 'PAYMENT_REQUIRED', `${what} opens once the student has paid for this request.`);
  }
}

module.exports = { assertPaid };
