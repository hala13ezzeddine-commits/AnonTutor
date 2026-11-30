const { query } = require('../config/db');

/**
 * Saves a review. The UNIQUE (assignment_id, reviewer_id) constraint blocks a second review (error 23505).
 * @param {{ assignmentId: number, reviewerId: number|string, rating: number, comment: string|null }} review
 * @returns {Promise<object>} { review_id, rating, comment, created_at }
 */
async function create({ assignmentId, reviewerId, rating, comment }) {
  const result = await query(
    `INSERT INTO reviews (assignment_id, reviewer_id, rating, comment)
     VALUES ($1, $2, $3, $4)
     RETURNING review_id, rating, comment, created_at`,
    [assignmentId, reviewerId, rating, comment]
  );
  return result.rows[0];
}

/**
 * Both reviews of one job (student's and tutor's), with the reviewer's role and pseudonym (never their ID).
 * @param {number} assignmentId
 * @returns {Promise<object[]>} [{ review_id, rating, comment, created_at, reviewer_role, reviewer_name }]
 */
async function findForAssignment(assignmentId) {
  const result = await query(
    `SELECT rv.review_id, rv.rating, rv.comment, rv.created_at,
            CASE WHEN rv.reviewer_id = ra.tutor_id THEN 'tutor' ELSE 'student' END AS reviewer_role,
            u.anonymous_name AS reviewer_name
       FROM reviews rv
       JOIN request_assignments ra ON ra.assignment_id = rv.assignment_id
       JOIN users u ON u.user_id = rv.reviewer_id
      WHERE rv.assignment_id = $1
      ORDER BY rv.created_at`,
    [assignmentId]
  );
  return result.rows;
}

/**
 * A tutor's rating: the average of the reviews STUDENTS gave them (their own reviews of students don't count).
 * @param {number|string} tutorId
 * @returns {Promise<{ average: number|null, count: number }>}
 */
async function summaryForTutor(tutorId) {
  const result = await query(
    `SELECT ROUND(AVG(rv.rating), 1)::float AS average, COUNT(*)::int AS count
       FROM reviews rv
       JOIN request_assignments ra ON ra.assignment_id = rv.assignment_id
      WHERE ra.tutor_id = $1 AND rv.reviewer_id <> ra.tutor_id`,
    [tutorId]
  );
  return result.rows[0];
}

/**
 * The latest reviews students wrote about a tutor.
 * @param {number|string} tutorId
 * @param {number} limit
 * @returns {Promise<object[]>} [{ rating, comment, created_at, subject_name, reviewer_name }]
 */
async function recentForTutor(tutorId, limit) {
  const result = await query(
    `SELECT rv.rating, rv.comment, rv.created_at, s.name AS subject_name, u.anonymous_name AS reviewer_name
       FROM reviews rv
       JOIN request_assignments ra ON ra.assignment_id = rv.assignment_id
       JOIN help_requests r ON r.request_id = ra.request_id
       JOIN subjects s ON s.subject_id = r.subject_id
       JOIN users u ON u.user_id = rv.reviewer_id
      WHERE ra.tutor_id = $1 AND rv.reviewer_id <> ra.tutor_id
      ORDER BY rv.created_at DESC
      LIMIT $2`,
    [tutorId, limit]
  );
  return result.rows;
}

module.exports = { create, findForAssignment, summaryForTutor, recentForTutor };
