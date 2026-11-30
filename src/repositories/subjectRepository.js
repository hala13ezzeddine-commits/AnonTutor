//only sql no business rules returns null not "not found"
const { query, pool } = require('../config/db');

async function findAll() {
  const result = await query('SELECT subject_id, name FROM subjects ORDER BY name');
  return result.rows;
}

async function findById(subjectId) {
  const result = await query('SELECT subject_id, name FROM subjects WHERE subject_id = $1', [subjectId]);
  return result.rows[0] || null;
}

async function findByName(name) {
  const result = await query('SELECT subject_id, name FROM subjects WHERE LOWER(name) = LOWER($1)', [name]);
  return result.rows[0] || null;
}

async function create(name, client = pool) {
  const result = await client.query(
    'INSERT INTO subjects (name) VALUES ($1) RETURNING subject_id, name',
    [name]
  );
  return result.rows[0];
}

module.exports = { findAll, findById, findByName, create };