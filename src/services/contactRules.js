// Detects personal contact details (emails, phone numbers, social / messaging accounts).
// Pure functions: no database, no network, so they are instant and easy to test.
// The rules aim to stop obvious contact sharing without blocking normal math (e.g. "x = 1234567").

const PLATFORMS = 'whats\\s?app|insta(?:gram)?|ig|snap(?:chat)?|telegram|tiktok|discord|facebook|fb|messenger|signal|wechat|twitter|linkedin';

const RULES = [
  // sara@gmail.com
  { type: 'email', regex: /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i },
  // sara [at] gmail [dot] com  /  sara at gmail dot com
  { type: 'email', regex: /\b[a-z0-9._%+-]+\s*[[(]?\s*at\s*[\])]?\s*[a-z0-9-]+\s*[[(]?\s*dot\s*[\])]?\s*(?:com|net|org|edu|lb|co|io)\b/i },

  // +961 3 123 456  /  00961 71 123456  (country code + 7 to 12 more digits, spaces/dots/dashes allowed)
  { type: 'phone', regex: /(?:\+|\b00)\d{1,3}(?:[\s.-]*\d){7,12}\b/ },
  // 03 123 456  /  71-123-456  /  01 123456  (Lebanese numbers: 8 digits starting with 0x, 70, 71, 76-79 or 81)
  { type: 'phone', regex: /\b(?:0\d|7[016-9]|81)[\s.-]?\d{3}[\s.-]?\d{3}\b/ },

  // instagram.com/sara, wa.me/96171..., t.me/sara ...
  { type: 'social', regex: /\b(?:instagram\.com|instagr\.am|wa\.me|whatsapp\.com|t\.me|telegram\.me|facebook\.com|fb\.com|m\.me|snapchat\.com|tiktok\.com|discord\.gg|discord\.com|linkedin\.com|twitter\.com|x\.com)\b/i },
  // "insta: @sara.k", "snap @sara_k"
  { type: 'social', regex: new RegExp(`\\b(?:${PLATFORMS})\\s*[:-]?\\s*@[a-z0-9_.]{2,30}`, 'i') },
  // "add me on whatsapp", "text me on insta", "dm me on telegram"
  { type: 'social', regex: new RegExp(`\\b(?:add|text|message|msg|dm|call|contact|reach|follow|find)\\s+me\\s+(?:on|at|via)\\s+(?:${PLATFORMS})\\b`, 'i') },
  // "my whatsapp is ...", "my number: ...", "my email is ..."
  { type: 'social', regex: new RegExp(`\\bmy\\s+(?:${PLATFORMS})\\s*(?:is|:)`, 'i') },
  { type: 'phone', regex: /\bmy\s+(?:number|phone(?:\s+number)?|mobile)\s*(?:is|:)/i },
  { type: 'email', regex: /\bmy\s+e-?mail\s*(?:is|:)/i },
];

/**
 * Finds contact details in a piece of text.
 * @param {string} text - Any user-written text (chat message, description, title).
 * @returns {{ type: 'email' | 'phone' | 'social' }[]} One entry per rule that matched (empty array = clean).
 */
function findContactDetails(text) {
  if (typeof text !== 'string' || text === '') return [];
  return RULES.filter((rule) => rule.regex.test(text)).map((rule) => ({ type: rule.type }));
}

module.exports = { findContactDetails };
