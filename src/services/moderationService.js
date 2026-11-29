// Content moderation for anything users write that other users will see.
//   1. Contact-detail rules (local, instant): keep users anonymous.
//   2. OpenAI moderation endpoint (external API): harassment, hate, sexual content, violence, self-harm...
// Text with contact details is stopped at step 1, so it is never sent to OpenAI.

const AppError = require('../utils/AppError');
const { findContactDetails } = require('./contactRules');

const OPENAI_MODERATION_URL = 'https://api.openai.com/v1/moderations';
const OPENAI_MODEL = 'omni-moderation-latest';
const TIMEOUT_MS = 3000;

const CONTACT_LABELS = {
  email: 'email addresses',
  phone: 'phone numbers',
  social: 'social media or messaging accounts',
};

let warnedMissingKey = false;

/**
 * Asks the OpenAI moderation endpoint whether a text is harmful.
 * FAIL OPEN: if the key is missing, the API is slow (> 3 s) or it answers with an error,
 * the text is treated as allowed, so the chat never breaks because of an outside service.
 * @param {string} text - The text to check.
 * @returns {Promise<{ flagged: boolean, categories: string[], checked: boolean }>}
 *   flagged: OpenAI considers the text harmful; categories: e.g. ["harassment"];
 *   checked: false when the check was skipped (no key, timeout, API error).
 */
async function checkWithOpenAI(text) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    if (!warnedMissingKey) {
      console.warn('OPENAI_API_KEY is not set: AI moderation is off (contact-detail rules still apply).');
      warnedMissingKey = true;
    }
    return { flagged: false, categories: [], checked: false };
  }

  try {
    const response = await fetch(OPENAI_MODERATION_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: OPENAI_MODEL, input: text }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`OpenAI answered ${response.status}`);

    const json = await response.json();
    const result = json.results && json.results[0];
    if (!result) throw new Error('OpenAI returned no result');

    const categories = Object.entries(result.categories || {})
      .filter(([, isFlagged]) => isFlagged)
      .map(([name]) => name);
    return { flagged: Boolean(result.flagged), categories, checked: true };
  } catch (err) {
    // Never log the text itself: it may be private.
    console.warn(`Moderation check skipped (fail open): ${err.message}`);
    return { flagged: false, categories: [], checked: false };
  }
}

/**
 * Throws if a text may not be published: contact details first, then OpenAI moderation.
 * Used by the chat, help requests, and study materials (REST, EJS pages and Socket.IO share it).
 * @param {string} text - The text to check (empty or missing text is allowed).
 * @param {{ where?: string }} [options] - How to name the text in the error, e.g. "your message".
 * @returns {Promise<void>} Resolves when the text is allowed.
 * @throws {AppError} 400 CONTACT_DETAILS_BLOCKED or 400 CONTENT_BLOCKED.
 */
async function assertAllowed(text, { where = 'your text' } = {}) {
  if (typeof text !== 'string' || text.trim() === '') return;

  const found = findContactDetails(text);
  if (found.length > 0) {
    const kinds = [...new Set(found.map((f) => CONTACT_LABELS[f.type]))].join(', ');
    throw new AppError(
      400,
      'CONTACT_DETAILS_BLOCKED',
      `For your privacy, ${kinds} can't be shared on AnonTutor. Please remove them from ${where}.`
    );
  }

  const result = await checkWithOpenAI(text);
  if (result.flagged) {
    const reasons = result.categories.map((c) => c.replace(/[/_-]/g, ' ')).join(', ') || 'inappropriate content';
    throw new AppError(
      400,
      'CONTENT_BLOCKED',
      `This was blocked because it may break our community guidelines (${reasons}). Please rephrase ${where}.`
    );
  }
}

module.exports = { assertAllowed, checkWithOpenAI };
