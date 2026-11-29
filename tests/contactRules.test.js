// Run with: npm test
const { test } = require('node:test');
const assert = require('node:assert');
const { findContactDetails } = require('../src/services/contactRules');

const types = (text) => findContactDetails(text).map((f) => f.type);

test('detects email addresses', () => {
  assert.ok(types('write to sara.k@gmail.com').includes('email'));
  assert.ok(types('sara [at] gmail [dot] com').includes('email'));
  assert.ok(types('sara at gmail dot com').includes('email'));
  assert.deepStrictEqual([...new Set(types('my email is sara@gmail.com'))], ['email']);
});

test('detects phone numbers', () => {
  assert.ok(types('my number is 3 12 34 56').includes('phone'));
  for (const text of ['call +961 3 123 456', '00961 71 123456', 'my num 03 123 456', '71-123-456', '70123456', '01 123456']) {
    assert.ok(types(text).includes('phone'), text);
  }
});

test('detects social media and messaging accounts', () => {
  for (const text of ['instagram.com/sara', 'wa.me/96171123456', 't.me/sara_k', 'insta: @sara.k',
    'add me on whatsapp', 'text me on insta', 'my snap is sara_k']) {
    assert.ok(types(text).includes('social'), text);
  }
});

test('does NOT block normal tutoring messages with numbers', () => {
  for (const text of [
    'x = 1234567', '2^20 = 1048576', 'The answer is 3.14159265', 'Page 123, exercise 456',
    'Meet at 7:30 for the session', 'Integrate from 0 to 10', 'see equation (12) and (13)',
    'I got 78 out of 100', '@SwiftFox thanks!', 'The year 2026 and 1999', 'Chapter 3 at the end',
  ]) {
    assert.deepStrictEqual(types(text), [], text);
  }
});

test('handles empty or non-text input', () => {
  assert.deepStrictEqual(findContactDetails(''), []);
  assert.deepStrictEqual(findContactDetails(undefined), []);
});
