// Run with: npm test   (pure functions: dates are passed in, no database)
const { test } = require('node:test');
const assert = require('node:assert');
const { availabilityScore, scoreTutor } = require('../src/services/matchingRules');

// Test dates use 30 November 2026, which is a Monday (local time)
const monday = (h, m = 0) => { const d = new Date(2026, 10, 30, h, m); return d; }; // 30 Nov 2026 = Monday
const live = (from, to) => ({ helpMode: 'live', liveStart: monday(...from), liveEnd: monday(...to), budget: 20, deadline: monday(...from) });
const now = new Date(2026, 10, 25, 9, 0);

test('test dates: 30 Nov 2026 is a Monday', () => {
  assert.strictEqual(monday(12).getDay(), 1);
});

test('live: availability fully covering the scheduled slot = 1', () => {
  const availability = { mon: ['12:00-15:00'] };
  assert.strictEqual(availabilityScore(availability, live([12, 30], [14, 0]), now), 1);
});

test('live: two slots together covering the session also count as full', () => {
  const availability = { mon: ['12:00-13:00', '13:00-14:30'] };
  assert.strictEqual(availabilityScore(availability, live([12, 30], [14, 0]), now), 1);
});

test('live: partly covered = 0.5', () => {
  const availability = { mon: ['13:00-18:00'] };
  assert.strictEqual(availabilityScore(availability, live([12, 30], [14, 0]), now), 0.5);
});

test('live: not available at that time (or another day) = 0 → not eligible', () => {
  assert.strictEqual(availabilityScore({ mon: ['18:00-21:00'], tue: ['12:00-15:00'] }, live([12, 30], [14, 0]), now), 0);
  assert.strictEqual(scoreTutor({ skillLevel: 5, hourlyRate: 10, availability: {} }, live([12, 30], [14, 0]), now), null);
});

test('live: a slot ending at 23:59 covers a session until midnight', () => {
  assert.strictEqual(availabilityScore({ mon: ['00:00-23:59'] }, live([22, 0], [24, 0]), now), 1);
});

test('async: 2+ hours of availability before the deadline = 1, less = 0.5', () => {
  const request = { helpMode: 'async', budget: 20, deadline: monday(23) };
  assert.strictEqual(availabilityScore({ mon: ['18:00-21:00'] }, request, now), 1);
  assert.strictEqual(availabilityScore({ mon: ['18:00-18:30'] }, request, now), 0.5);
});

test('score = 0.5 × skill + 0.3 × availability + 0.2 × price fit', () => {
  const r = scoreTutor({ skillLevel: 4, hourlyRate: 40, availability: { mon: ['12:00-15:00'] } }, live([12, 30], [14, 0]), now);
  // skill 0.8, availability 1, price 20/40 = 0.5 → 0.4 + 0.3 + 0.1 = 0.8
  assert.deepStrictEqual(r, { score: 0.8, breakdown: { skill: 0.8, availability: 1, price_fit: 0.5 } });
});
