const paymentService = require('../services/paymentService');
const { roomName, userRoom } = require('../sockets/socketUtils');

/**
 * Tells both people of the job (chat page, chat panel) that the payment arrived, so the chat unlocks live.
 * @param {import('socket.io').Server} io
 * @param {{ payment: object, assignment: object, recipientIds: number[] }} result - from paymentService.payDemo
 */
function announcePayment(io, { payment, assignment, recipientIds }) {
  const event = { assignment_id: assignment.assignment_id, request_id: payment.request_id };
  io.to([roomName(assignment.assignment_id), ...recipientIds.map(userRoom)]).emit('payment-confirmed', event);
}

// POST /api/payments { request_id }: DEMO payment (no provider, nothing charged)
async function createPayment(req, res) {
  const result = await paymentService.payDemo(req.user, req.body.request_id);
  announcePayment(req.app.get('io'), result);
  res.status(201).json({ data: result.payment });
}

// POST /api/webhooks/payments: for a future payment provider → 501
async function webhook() {
  await paymentService.handleProviderWebhook();
}

// GET /api/admin/payouts
async function listPayouts(req, res) {
  res.json({ data: await paymentService.getAdminPayouts() });
}

// PATCH /api/admin/payouts/:id { reference, paid_on? }: the admin sent the money to the tutor
async function recordPayout(req, res) {
  const payout = await paymentService.recordPayout(req.user, Number(req.params.id), {
    reference: req.body.reference,
    paidOn: req.body.paid_on || undefined,
  });
  res.json({ data: payout });
}

module.exports = { createPayment, webhook, listPayouts, recordPayout, announcePayment };
