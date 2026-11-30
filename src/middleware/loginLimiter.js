// Login rate limiting: after 5 FAILED logins for the same email from the same IP address within
// 15 minutes, further attempts are refused with 429 until the oldest failure is 15 minutes old.
// This stops password guessing. Counts are kept in memory (they reset when the server restarts).

const AppError = require('../utils/AppError');

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;
const failures = new Map(); // "ip|email" → [timestamps of recent failures]

function keyFor(req) {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  return `${req.ip}|${email}`;
}

// Failures still inside the window (older ones are forgotten)
function recentFailures(key) {
  const now = Date.now();
  const list = (failures.get(key) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length > 0) failures.set(key, list);
  else failures.delete(key);
  return list;
}

/**
 * Throws if this IP + email has too many recent failed logins.
 * @param {import('express').Request} req - uses req.ip and req.body.email
 * @throws {AppError} 429 TOO_MANY_ATTEMPTS
 */
function assertLoginAllowed(req) {
  const list = recentFailures(keyFor(req));
  if (list.length >= MAX_FAILURES) {
    const minutes = Math.ceil((WINDOW_MS - (Date.now() - list[0])) / 60000);
    throw new AppError(429, 'TOO_MANY_ATTEMPTS',
      `Too many failed login attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`);
  }
}

/**
 * Express middleware version of assertLoginAllowed (used on POST /api/auth/login).
 * @returns {void} calls next() or next(AppError 429)
 */
function limitLogin(req, res, next) {
  try {
    assertLoginAllowed(req);
    next();
  } catch (err) {
    next(err);
  }
}

/** Records one failed login (wrong email or password) for this IP + email. @returns {void} */
function recordLoginFailure(req) {
  const key = keyFor(req);
  const list = recentFailures(key);
  list.push(Date.now());
  failures.set(key, list);
}

/** Forgets the failures after a successful login. @returns {void} */
function clearLoginFailures(req) {
  failures.delete(keyFor(req));
}

// Housekeeping: drop expired entries every 15 minutes so memory doesn't grow forever.
setInterval(() => {
  for (const key of failures.keys()) recentFailures(key);
}, WINDOW_MS).unref();

module.exports = { assertLoginAllowed, limitLogin, recordLoginFailure, clearLoginFailures, MAX_FAILURES };
