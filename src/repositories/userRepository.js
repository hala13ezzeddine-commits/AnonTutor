const { query } = require('../config/db');

// Includes password_hash: ONLY for login checks. Never send this result to the client.
async function findByEmailForAuth(email) {
  const result = await query(
    `SELECT user_id, email, password_hash, role, anonymous_name, is_active
       FROM users
      WHERE email = $1`,
    [email]
  );
  return result.rows[0] || null;
}

async function findByAnonymousName(anonymousName) {
  const result = await query(
    'SELECT user_id FROM users WHERE LOWER(anonymous_name) = LOWER($1)',
    [anonymousName]
  );
  return result.rows[0] || null;
}

async function create({ email, passwordHash, role, anonymousName }) {
  const result = await query(
    `INSERT INTO users (email, password_hash, role, anonymous_name)
     VALUES ($1, $2, $3, $4)
     RETURNING user_id, role, anonymous_name, created_at`,
    [email, passwordHash, role, anonymousName]
  );
  return result.rows[0];
}

async function findById(userId) {
  const result = await query(
    `SELECT user_id, email, role, anonymous_name, is_active, created_at
       FROM users
      WHERE user_id = $1`,
    [userId]
  );
  return result.rows[0] || null;
}

module.exports = { findByEmailForAuth, findByAnonymousName, findById, create };