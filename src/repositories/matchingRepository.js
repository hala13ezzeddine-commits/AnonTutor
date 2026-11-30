const { query } = require('../config/db');

// Active tutors who teach the subject, have NOT declined this request, and (for a live request)
// are not already booked for an overlapping accepted live session.
async function findCandidateTutors({ subjectId, requestId, liveStart = null, liveEnd = null }) {
  const result = await query(
    `SELECT u.user_id AS tutor_id, u.anonymous_name,
            tp.hourly_rate, tp.availability, ts.skill_level,
            -- the tutor's rating from students (shown on match cards; not part of the score formula)
            (SELECT ROUND(AVG(rv.rating), 1)::float FROM reviews rv
               JOIN request_assignments ra2 ON ra2.assignment_id = rv.assignment_id
              WHERE ra2.tutor_id = ts.tutor_id AND rv.reviewer_id <> ts.tutor_id) AS rating_avg,
            (SELECT COUNT(*) FROM reviews rv
               JOIN request_assignments ra2 ON ra2.assignment_id = rv.assignment_id
              WHERE ra2.tutor_id = ts.tutor_id AND rv.reviewer_id <> ts.tutor_id)::int AS rating_count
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
            )
        AND ($3::timestamptz IS NULL OR NOT EXISTS (
              SELECT 1
                FROM request_assignments busy
                JOIN help_requests br ON br.request_id = busy.request_id
               WHERE busy.tutor_id = ts.tutor_id AND busy.status = 'accepted'
                 AND br.help_mode = 'live' AND br.request_id <> $2
                 AND br.live_start < $4 AND br.live_end > $3
            ))`,
    [subjectId, requestId, liveStart, liveEnd]
  );
  return result.rows;
}

module.exports = { findCandidateTutors };