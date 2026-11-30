const isPositiveInt = (v) => Number.isInteger(v) && v > 0;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * POST /api/payments body: { request_id } (demo payment by the student)
 * @returns {{ field: string, message: string }[]}
 */
function validateCreatePayment(req) {
  return isPositiveInt(req.body.request_id) ? [] : [{ field: 'request_id', message: 'request_id must be a positive integer.' }];
}

/**
 * PATCH /api/admin/payouts/:id body: { reference, paid_on? }
 * reference: the transfer reference (3-100 characters, e.g. "Whish #4821")
 * paid_on: the transfer date "YYYY-MM-DD", not in the future (default: today)
 * @returns {{ field: string, message: string }[]}
 */
function validateRecordPayout(req) {
  const errors = [];
  const { reference, paid_on: paidOn } = req.body;
  if (typeof reference !== 'string' || reference.trim().length < 3 || reference.trim().length > 100) {
    errors.push({ field: 'reference', message: 'Enter the transfer reference (3-100 characters).' });
  }
  if (paidOn !== undefined && paidOn !== null && paidOn !== '') {
    const date = new Date(`${paidOn}T12:00:00`);
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    if (typeof paidOn !== 'string' || !DATE.test(paidOn) || Number.isNaN(date.getTime())) {
      errors.push({ field: 'paid_on', message: 'paid_on must be a date like 2026-11-30.' });
    } else if (date > today) {
      errors.push({ field: 'paid_on', message: 'The transfer date cannot be in the future.' });
    }
  }
  return errors;
}

module.exports = { validateCreatePayment, validateRecordPayout };
