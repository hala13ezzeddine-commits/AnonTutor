// PAYMENTS: DEMO MODE
// The flow (from the proposal): the platform is the intermediary.
//   1. When a tutor accepts, the student pays the full budget to the platform. The job's chat (messages, files,
//      live session) stays locked until then (see paymentGuard.assertPaid).
//   2. When the job is completed, a pending payout is created for the tutor: amount - 10% platform fee
//      (assignmentService, in the same transaction as the completion).
//   3. An admin sends the money and records the transfer (date + reference) here.
//
// DEMO MODE: there is no payment provider yet, so "Pay" saves the payment directly as paid, with a DEMO-...
// reference, and no money moves. A sandbox provider (e.g. Stripe test mode, confirmed by a signed webhook)
// is future work: the webhook endpoint answers 501 Not Implemented.

const crypto = require('crypto');
const requestService = require('./requestService');
const assignmentService = require('./assignmentService');
const paymentRepository = require('../repositories/paymentRepository');
const auditRepository = require('../repositories/auditRepository');
const { withTransaction } = require('../config/db');
const AppError = require('../utils/AppError');

const PLATFORM_FEE_RATE = 0.10; // 10% kept by the platform

/**
 * Splits an amount into the platform fee and what the tutor receives. Works in cents to avoid float errors.
 * @param {number|string} amount - e.g. 20 or "20.00"
 * @returns {{ amount: number, platform_fee: number, tutor_receives: number, fee_rate: number }}
 *   e.g. computeSplit(20) → { amount: 20, platform_fee: 2, tutor_receives: 18, fee_rate: 0.1 }
 */
function computeSplit(amount) {
  const cents = Math.round(Number(amount) * 100);
  const feeCents = Math.round(cents * PLATFORM_FEE_RATE);
  return { amount: cents / 100, platform_fee: feeCents / 100, tutor_receives: (cents - feeCents) / 100, fee_rate: PLATFORM_FEE_RATE };
}

// The student's accepted (or completed) job for this request, or a 409.
async function findPayableAssignment(user, requestId) {
  const assignment = (await assignmentService.listMyAssignments(user))
    .find((a) => String(a.request_id) === String(requestId) && ['accepted', 'completed'].includes(a.status));
  if (!assignment) throw AppError.conflict('You can pay once a tutor has accepted your request.');
  return assignment;
}

/**
 * Data for the checkout page (student owner only).
 * @param {object} user - req.user
 * @param {number} requestId
 * @returns {Promise<{ request, assignment, tutorName: string, split: object, payment: object|null }>}
 *   payment is the existing payment (already paid) or null
 * @throws {AppError} 404 not your request, 409 no accepted tutor yet
 */
async function getCheckout(user, requestId) {
  const request = await requestService.getRequest(user, requestId);
  const assignment = await findPayableAssignment(user, requestId);
  const payment = await paymentRepository.findActiveForRequest(requestId);
  return { request, assignment, tutorName: assignment.tutor_name, split: computeSplit(request.budget), payment };
}

/**
 * DEMO payment: the student pays for an accepted request, which unlocks the job's chat.
 * Saved as "paid" right away (no provider), with a unique DEMO-... reference.
 * @param {object} user - the student who owns the request
 * @param {number} requestId
 * @returns {Promise<{ payment: object, assignment: object, recipientIds: number[] }>} recipientIds: who to notify live
 * @throws {AppError} 404 not your request, 409 no accepted tutor / already paid
 */
async function payDemo(user, requestId) {
  const request = await requestService.getRequest(user, requestId);
  const assignment = await findPayableAssignment(user, requestId);
  if (assignment.status !== 'accepted') throw AppError.conflict('This job is already completed.');
  if (await paymentRepository.isPaid(requestId)) throw AppError.conflict('This request is already paid.');

  const split = computeSplit(request.budget);
  try {
    const payment = await paymentRepository.createPaid({
      requestId,
      amount: split.amount,
      platformFee: split.platform_fee,
      providerRef: `DEMO-${crypto.randomUUID()}`,
    });
    return { payment, assignment, recipientIds: [user.user_id, assignment.tutor_id] };
  } catch (err) {
    // Two clicks at the same time: the partial unique index lets only one payment through
    if (err.code === '23505') throw AppError.conflict('This request is already paid.');
    throw err;
  }
}

/**
 * Has this request been paid? (used by the pages to show "Paid" or the Pay button)
 * @param {number|string} requestId
 * @returns {Promise<boolean>}
 */
async function isPaid(requestId) {
  return paymentRepository.isPaid(requestId);
}

/**
 * A tutor's earnings: payouts (pending = owed, paid = sent by an admin with a reference).
 * @param {object} user - a tutor
 * @returns {Promise<{ payouts: object[], totalOwed: number, totalReceived: number }>}
 */
async function getTutorEarnings(user) {
  const payouts = await paymentRepository.listPayoutsForTutor(user.user_id);
  const sum = (status) => payouts.filter((p) => p.status === status)
    .reduce((total, p) => total + Math.round(Number(p.payout_amount) * 100), 0) / 100;
  return { payouts, totalOwed: sum('pending'), totalReceived: sum('paid') };
}

/**
 * Admin overview: every payout (pending first) and the platform's totals.
 * @returns {Promise<{ payouts: object[], totals: { paid_by_students, platform_fees, owed_to_tutors, paid_to_tutors } }>}
 */
async function getAdminPayouts() {
  const [payouts, totals] = await Promise.all([paymentRepository.listPayouts(), paymentRepository.totals()]);
  return { payouts, totals };
}

/**
 * Admin records that a payout was sent to the tutor (manual transfer), with its audit-log row, in one transaction.
 * @param {object} admin - req.user
 * @param {number} payoutId
 * @param {{ reference: string, paidOn?: string }} input - transfer reference (e.g. "Whish #4821"), date "YYYY-MM-DD" (default today)
 * @returns {Promise<object>} the updated payout
 * @throws {AppError} 404 unknown payout, 409 already recorded
 */
async function recordPayout(admin, payoutId, { reference, paidOn }) {
  const payout = await paymentRepository.findPayoutById(payoutId);
  if (!payout) throw AppError.notFound('Payout not found.');
  if (payout.status !== 'pending') throw AppError.conflict('This payout was already recorded.');

  const paidAt = paidOn ? new Date(`${paidOn}T12:00:00`) : new Date();
  await withTransaction(async (client) => {
    const changed = await paymentRepository.markPayoutPaid({ payoutId, reference: reference.trim(), paidAt }, client);
    if (!changed) throw AppError.conflict('This payout was already recorded.');
    await auditRepository.create({
      adminId: admin.user_id,
      action: 'payout.record',
      entityType: 'payout',
      entityId: payoutId,
      details: { reference: reference.trim(), amount: payout.payout_amount, tutor: payout.tutor_name },
    }, client);
  });
  return paymentRepository.findPayoutById(payoutId);
}

/** POST /api/webhooks/payments: would verify the provider's signature and mark the payment paid. @throws {AppError} 501 */
async function handleProviderWebhook() {
  throw new AppError(501, 'NOT_IMPLEMENTED', 'No payment provider is connected yet: sandbox payments are planned for a future version.');
}

module.exports = {
  PLATFORM_FEE_RATE,
  computeSplit,
  getCheckout,
  payDemo,
  isPaid,
  getTutorEarnings,
  getAdminPayouts,
  recordPayout,
  handleProviderWebhook,
};
