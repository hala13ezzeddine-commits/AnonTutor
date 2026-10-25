const { query } = require('../config/db');

async function findProfileByUserId(userId) {
  const result = await query(
    `SELECT user_id, bio, qualification_summary, hourly_rate, availability
       FROM tutor_profiles
      WHERE user_id = $1`,
    [userId]
  );
  return result.rows[0] || null;
}

async function upsertProfile({ userId, bio, qualificationSummary, hourlyRate, availability }) {
  const result = await query(
    `INSERT INTO tutor_profiles (user_id, bio, qualification_summary, hourly_rate, availability)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id) DO UPDATE
       SET bio                   = EXCLUDED.bio,
           qualification_summary = EXCLUDED.qualification_summary,
           hourly_rate           = EXCLUDED.hourly_rate,
           availability          = EXCLUDED.availability
     RETURNING user_id, bio, qualification_summary, hourly_rate, availability`,
    [userId, bio, qualificationSummary, hourlyRate, JSON.stringify(availability)]
  );
  return result.rows[0];
}

async function findSubjectsByTutorId(tutorId) {
  const result = await query(
    `SELECT s.subject_id, s.name, ts.skill_level
       FROM tutor_subjects ts
       JOIN subjects s ON s.subject_id = ts.subject_id
      WHERE ts.tutor_id = $1
      ORDER BY s.name`,
    [tutorId]
  );
  return result.rows;
}

async function upsertTutorSubject({ tutorId, subjectId, skillLevel }) {
  const result = await query(
    `INSERT INTO tutor_subjects (tutor_id, subject_id, skill_level)
     VALUES ($1, $2, $3)
     ON CONFLICT (tutor_id, subject_id) DO UPDATE
       SET skill_level = EXCLUDED.skill_level
     RETURNING tutor_id, subject_id, skill_level`,
    [tutorId, subjectId, skillLevel]
  );
  return result.rows[0];
}

async function deleteTutorSubject({ tutorId, subjectId }) {
  const result = await query(
    'DELETE FROM tutor_subjects WHERE tutor_id = $1 AND subject_id = $2',
    [tutorId, subjectId]
  );
  return result.rowCount > 0;
}

// Public view: pseudonym only, never email. Only active tutors.
async function findPublicProfile(tutorId) {
  const result = await query(
    `SELECT u.user_id, u.anonymous_name, tp.bio, tp.qualification_summary,
            tp.hourly_rate, tp.availability
       FROM tutor_profiles tp
       JOIN users u ON u.user_id = tp.user_id
      WHERE tp.user_id = $1
        AND u.is_active = true
        AND u.role = 'tutor'`,
    [tutorId]
  );
  return result.rows[0] || null;
}

module.exports = {
  findProfileByUserId,
  upsertProfile,
  findSubjectsByTutorId,
  upsertTutorSubject,
  deleteTutorSubject,
  findPublicProfile,
};