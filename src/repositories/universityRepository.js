const { query, pool } = require('../config/db');

async function findAll() {
  const result = await query('SELECT university_id, name FROM universities ORDER BY name');
  return result.rows;
}

async function findById(universityId) {
  const result = await query('SELECT university_id, name FROM universities WHERE university_id = $1', [universityId]);
  return result.rows[0] || null;
}

async function findByName(name) {
  const result = await query('SELECT university_id FROM universities WHERE LOWER(name) = LOWER($1)', [name]);
  return result.rows[0] || null;
}

async function create(name, client = pool) {
  const result = await client.query(
    'INSERT INTO universities (name) VALUES ($1) RETURNING university_id, name',
    [name]
  );
  return result.rows[0];
}

module.exports = { findAll, findById, findByName, create };