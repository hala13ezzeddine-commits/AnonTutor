// Payments in DEMO MODE (no provider yet): the student pays with one click, which unlocks the chat;
// the admin records each payout to a tutor. The provider webhook is future work (501).
const express = require('express');
const paymentController = require('../controllers/paymentController');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateIdParam } = require('../validators/commonValidators');
const { validateCreatePayment, validateRecordPayout } = require('../validators/paymentValidators');

const router = express.Router();
const adminOnly = [requireAuth, requireRole('admin')];

router.post('/payments', requireAuth, requireRole('student'), validate(validateCreatePayment), asyncHandler(paymentController.createPayment));
router.post('/webhooks/payments', asyncHandler(paymentController.webhook)); // would be called by the payment provider
router.get('/admin/payouts', adminOnly, asyncHandler(paymentController.listPayouts));
router.patch('/admin/payouts/:id', adminOnly, validate(validateIdParam), validate(validateRecordPayout), asyncHandler(paymentController.recordPayout));

module.exports = router;
