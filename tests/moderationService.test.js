// Run with: npm test   (global fetch is replaced by a fake, so no real API calls are made)
const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const { assertAllowed, checkWithOpenAI } = require('../src/services/moderationService');

const realFetch = global.fetch;
let fetchCalls;

function fakeOpenAI(result) {
  global.fetch = async (url, options) => {
    fetchCalls.push({ url, body: JSON.parse(options.body) });
    return { ok: true, json: async () => ({ results: [result] }) };
  };
}

beforeEach(() => {
  fetchCalls = [];
  process.env.OPENAI_API_KEY = 'test-key';
});
afterEach(() => {
  global.fetch = realFetch;
  delete process.env.OPENAI_API_KEY;
});

test('allows clean text', async () => {
  fakeOpenAI({ flagged: false, categories: { harassment: false } });
  await assertAllowed('Can you explain integration by parts?');
  assert.strictEqual(fetchCalls.length, 1);
});

test('blocks text flagged by OpenAI with CONTENT_BLOCKED', async () => {
  fakeOpenAI({ flagged: true, categories: { harassment: true, hate: false } });
  await assert.rejects(assertAllowed('something rude'), (err) => {
    assert.strictEqual(err.statusCode, 400);
    assert.strictEqual(err.code, 'CONTENT_BLOCKED');
    assert.match(err.message, /harassment/);
    return true;
  });
});

test('blocks contact details WITHOUT calling OpenAI (privacy)', async () => {
  fakeOpenAI({ flagged: false, categories: {} });
  await assert.rejects(assertAllowed('call me on 03 123 456'), (err) => err.code === 'CONTACT_DETAILS_BLOCKED');
  assert.strictEqual(fetchCalls.length, 0);
});

test('fails open when OpenAI is unreachable or slow', async () => {
  global.fetch = async () => { throw new Error('timeout'); };
  await assertAllowed('hello');
  const result = await checkWithOpenAI('hello');
  assert.deepStrictEqual(result, { flagged: false, categories: [], checked: false });
});

test('fails open when OpenAI answers with an error status', async () => {
  global.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
  assert.strictEqual((await checkWithOpenAI('hello')).checked, false);
});

test('skips OpenAI when no API key is configured', async () => {
  delete process.env.OPENAI_API_KEY;
  global.fetch = async () => { throw new Error('should not be called'); };
  assert.strictEqual((await checkWithOpenAI('hello')).checked, false);
});
