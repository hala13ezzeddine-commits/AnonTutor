// Run with: npm test
const { test } = require('node:test');
const assert = require('node:assert');
const { computeSplit } = require('../src/services/paymentService');
const { validateReview } = require('../src/validators/reviewValidators');
const { validateCreateReport, validateResolveReport } = require('../src/validators/reportValidators');

test('computeSplit: 10% platform fee, exact cents (no float errors)', () => {
  assert.deepStrictEqual(computeSplit(20), { amount: 20, platform_fee: 2, tutor_receives: 18, fee_rate: 0.1 });
  assert.deepStrictEqual(computeSplit('19.99'), { amount: 19.99, platform_fee: 2, tutor_receives: 17.99, fee_rate: 0.1 });
  // fee + tutor share always add up to the amount (compared in cents: in JavaScript 0.03 + 0.27 = 0.30000000000000004)
  const s = computeSplit(0.3);
  assert.strictEqual(Math.round(s.platform_fee * 100) + Math.round(s.tutor_receives * 100), 30);
});

test('reviews: rating must be a whole number from 1 to 5', () => {
  assert.deepStrictEqual(validateReview({ body: { rating: 5 } }), []);
  for (const rating of [0, 6, 4.5, '5', undefined]) {
    assert.strictEqual(validateReview({ body: { rating } }).length, 1, String(rating));
  }
  assert.strictEqual(validateReview({ body: { rating: 3, comment: 'x'.repeat(2001) } })[0].field, 'comment');
});

test('reports: a person is reported through the job (assignment_id), content through target_id', () => {
  assert.deepStrictEqual(validateCreateReport({ body: { target_type: 'user', assignment_id: 4, reason_code: 'privacy' } }), []);
  assert.deepStrictEqual(validateCreateReport({ body: { target_type: 'message', target_id: 9, reason_code: 'spam' } }), []);
  assert.strictEqual(validateCreateReport({ body: { target_type: 'user', target_id: 9, reason_code: 'spam' } })[0].field, 'assignment_id');
  assert.strictEqual(validateCreateReport({ body: { target_type: 'post', target_id: 9, reason_code: 'spam' } })[0].field, 'target_type');
  assert.strictEqual(validateCreateReport({ body: { target_type: 'material', target_id: 9, reason_code: 'rude' } })[0].field, 'reason_code');
});

test('resolving a report: a note is required to take down a material or deactivate a user', () => {
  assert.deepStrictEqual(validateResolveReport({ body: { action: 'dismiss' } }), []);
  assert.strictEqual(validateResolveReport({ body: { action: 'deactivate_user' } })[0].field, 'note');
  assert.deepStrictEqual(validateResolveReport({ body: { action: 'reject_material', note: 'Copied exam' } }), []);
  assert.strictEqual(validateResolveReport({ body: { action: 'delete_everything' } })[0].field, 'action');
});
