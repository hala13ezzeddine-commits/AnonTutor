const { query, pool } = require('../config/db');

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
// Admin search. Admins may see emails (authorized access in the privacy model).
async function listForAdmin({ role, search }) {
  const pattern = search ? `%${search.replace(/[%_\\]/g, '\\$&')}%` : null;
  const result = await query(
    `SELECT user_id, email, role, anonymous_name, is_active, created_at
       FROM users
      WHERE ($1::text IS NULL OR role = $1)
        AND ($2::text IS NULL OR email ILIKE $2 OR anonymous_name ILIKE $2)
      ORDER BY created_at DESC
      LIMIT 100`,
    [role ?? null, pattern]
  );
  return result.rows;
}

async function setActive({ userId, isActive }, client = pool) {
  const result = await client.query(
    `UPDATE users SET is_active = $2
      WHERE user_id = $1 AND is_active <> $2
      RETURNING user_id, email, role, anonymous_name, is_active`,
    [userId, isActive]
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

module.exports = { findByEmailForAuth, findByAnonymousName, findById, create, listForAdmin, setActive };