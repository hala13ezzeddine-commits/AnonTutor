const { query, pool } = require('../config/db');

const COURSE_SELECT = `
  c.course_id, c.university_id, un.name AS university_name, c.course_code, c.title
  FROM courses c
  JOIN universities un ON un.university_id = c.university_id`;

// All courses, or only one university's courses if universityId is given.
async function findAll({ universityId }) {
  const result = await query(
    `SELECT ${COURSE_SELECT}
      WHERE ($1::bigint IS NULL OR c.university_id = $1)
      ORDER BY un.name, c.course_code`,
    [universityId ?? null]
  );
  return result.rows;
}

async function findById(courseId) {
  const result = await query(`SELECT ${COURSE_SELECT} WHERE c.course_id = $1`, [courseId]);
  return result.rows[0] || null;
}

async function findByCode({ universityId, courseCode }) {
  const result = await query(
    'SELECT course_id FROM courses WHERE university_id = $1 AND course_code = $2',
    [universityId, courseCode]
  );
  return result.rows[0] || null;
}

async function create({ universityId, courseCode, title }, client = pool) {
  const result = await client.query(
    `INSERT INTO courses (university_id, course_code, title)
     VALUES ($1, $2, $3)
     RETURNING course_id, university_id, course_code, title`,
    [universityId, courseCode, title]
  );
  return result.rows[0];
}

module.exports = { findAll, findById, findByCode, create };