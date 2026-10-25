const { query } = require('../config/db');

// Active tutors who teach the subject and have NOT already declined this request.
async function findCandidateTutors({ subjectId, requestId }) {
  const result = await query(
    `SELECT u.user_id AS tutor_id, u.anonymous_name,
            tp.hourly_rate, tp.availability, ts.skill_level
       FROM tutor_subjects ts
       JOIN tutor_profiles tp ON tp.user_id = ts.tutor_id
       JOIN users u           ON u.user_id  = tp.user_id
      WHERE ts.subject_id = $1
        AND u.is_active = true
        AND u.role = 'tutor'
        AND NOT EXISTS (
              SELECT 1
                FROM request_assignments ra
               WHERE ra.request_id = $2
                 AND ra.tutor_id = ts.tutor_id
                 AND ra.status = 'declined'
            )`,
    [subjectId, requestId]
  );
  return result.rows;
}

module.exports = { findCandidateTutors };