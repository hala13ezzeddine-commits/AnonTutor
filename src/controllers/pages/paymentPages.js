const paymentService = require('../../services/paymentService');
const { announcePayment } = require('../paymentController');
const { validateRecordPayout } = require('../../validators/paymentValidators');
const { isUserError } = require('../../utils/formUtils');

// GET /requests/:id/pay: the checkout page (or the receipt once paid)
async function checkout(req, res) {
  const data = await paymentService.getCheckout(req.user, Number(req.params.id));
  res.render('payments/checkout', { title: 'Payment', ...data });
}

// POST /requests/:id/pay: DEMO payment → the chat opens
async function pay(req, res) {
  const requestId = Number(req.params.id);
  try {
    const result = await paymentService.payDemo(req.user, requestId);
    announcePayment(req.app.get('io'), result);
    req.flash('success', 'Payment confirmed (demo mode). Your chat is open!');
    return res.redirect(`/assignments/${result.assignment.assignment_id}/chat`);
  } catch (err) {
    if (!isUserError(err)) throw err;
    req.flash('error', err.message);
    return res.redirect(`/requests/${requestId}`);
  }
}

// GET /tutor/earnings: the tutor's payouts (owed and received)
async function earnings(req, res) {
  const data = await paymentService.getTutorEarnings(req.user);
  res.render('payments/earnings', { title: 'Earnings', ...data, feeRate: paymentService.PLATFORM_FEE_RATE });
}

// GET /admin/payments: payouts to send and the totals
async function adminPayments(req, res) {
  const data = await paymentService.getAdminPayouts();
  const today = new Date();
  const todayValue = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  res.render('admin/payments', { title: 'Payments', ...data, feeRate: paymentService.PLATFORM_FEE_RATE, today: todayValue });
}

// POST /admin/payments/:id/payout: the admin sent the money to the tutor (same validator as the API)
async function recordPayout(req, res) {
  const body = { reference: req.body.reference, paid_on: req.body.paid_on };
  const errors = validateRecordPayout({ body });
  if (errors.length > 0) {
    req.flash('error', errors[0].message);
    return res.redirect('/admin/payments');
  }
  try {
    const payout = await paymentService.recordPayout(req.user, Number(req.params.id), { reference: body.reference, paidOn: body.paid_on || undefined });
    req.flash('success', `Payout to ${payout.tutor_name} recorded.`);
  } catch (err) {
    if (!isUserError(err)) throw err;
    req.flash('error', err.message);
  }
  return res.redirect('/admin/payments');
}

module.exports = { checkout, pay, earnings, adminPayments, recordPayout };
