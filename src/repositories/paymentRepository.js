// Payments (student → platform) and tutor payouts (platform → tutor). DEMO MODE: no payment provider yet,
// so a payment is saved directly as "paid" with a DEMO-... reference.
const { query, pool } = require('../config/db');

// The request's pending/paid payment (at most one, see uq_payments_one_active_per_request), or null.
async function findActiveForRequest(requestId, client = pool) {
  const result = await client.query(
    `SELECT payment_id, request_id, amount, platform_fee, status, provider_ref, created_at, paid_at
       FROM payments WHERE request_id = $1 AND status IN ('pending', 'paid')`,
    [requestId]
  );
  return result.rows[0] || null;
}

async function isPaid(requestId, client = pool) {
  const payment = await findActiveForRequest(requestId, client);
  return Boolean(payment && payment.status === 'paid');
}

async function createPaid({ requestId, amount, platformFee, providerRef }, client = pool) {
  const result = await client.query(
    `INSERT INTO payments (request_id, amount, platform_fee, status, provider_ref, paid_at)
     VALUES ($1, $2, $3, 'paid', $4, NOW())
     RETURNING payment_id, request_id, amount, platform_fee, status, provider_ref, created_at, paid_at`,
    [requestId, amount, platformFee, providerRef]
  );
  return result.rows[0];
}

// The pending payout created when a paid job is completed: amount = payment - platform fee.
async function createPayoutForRequest(requestId, tutorId, client = pool) {
  const result = await client.query(
    `INSERT INTO tutor_payouts (payment_id, tutor_id, amount)
     SELECT p.payment_id, $2, p.amount - p.platform_fee
       FROM payments p
      WHERE p.request_id = $1 AND p.status = 'paid'
     RETURNING payout_id`,
    [requestId, tutorId]
  );
  return result.rows[0] || null;
}

const PAYOUT_SELECT = `
  SELECT po.payout_id, po.status, po.amount AS payout_amount, po.reference, po.created_at, po.paid_at,
         p.payment_id, p.amount, p.platform_fee, p.provider_ref, p.paid_at AS payment_paid_at,
         r.request_id, s.name AS subject_name, tu.anonymous_name AS tutor_name, st.anonymous_name AS student_name
    FROM tutor_payouts po
    JOIN payments p       ON p.payment_id = po.payment_id
    JOIN help_requests r  ON r.request_id = p.request_id
    JOIN subjects s       ON s.subject_id = r.subject_id
    JOIN users tu         ON tu.user_id   = po.tutor_id
    JOIN users st         ON st.user_id   = r.student_id`;

// Every payout, pending first, then newest first (admin payments page).
async function listPayouts() {
  const result = await query(`${PAYOUT_SELECT} ORDER BY (po.status = 'pending') DESC, po.created_at DESC`);
  return result.rows;
}

async function listPayoutsForTutor(tutorId) {
  const result = await query(`${PAYOUT_SELECT} WHERE po.tutor_id = $1 ORDER BY po.created_at DESC`, [tutorId]);
  return result.rows;
}

// Totals for the admin page: what students paid, the platform's fees, what is owed / already sent to tutors.
async function totals() {
  const result = await query(
    `SELECT COALESCE(SUM(p.amount), 0)::float AS paid_by_students,
            COALESCE(SUM(p.platform_fee), 0)::float AS platform_fees,
            COALESCE((SELECT SUM(amount) FROM tutor_payouts WHERE status = 'pending'), 0)::float AS owed_to_tutors,
            COALESCE((SELECT SUM(amount) FROM tutor_payouts WHERE status = 'paid'), 0)::float AS paid_to_tutors
       FROM payments p WHERE p.status = 'paid'`
  );
  return result.rows[0];
}

// Marks a pending payout as sent. Guarded: returns false if it was not pending (already recorded).
async function markPayoutPaid({ payoutId, reference, paidAt }, client = pool) {
  const result = await client.query(
    `UPDATE tutor_payouts SET status = 'paid', reference = $2, paid_at = $3
      WHERE payout_id = $1 AND status = 'pending'`,
    [payoutId, reference, paidAt]
  );
  return result.rowCount > 0;
}

async function findPayoutById(payoutId) {
  const result = await query(`${PAYOUT_SELECT} WHERE po.payout_id = $1`, [payoutId]);
  return result.rows[0] || null;
}

module.exports = {
  findActiveForRequest, isPaid, createPaid, createPayoutForRequest,
  listPayouts, listPayoutsForTutor, totals, markPayoutPaid, findPayoutById,
};
