const matchingRepository = require('../repositories/matchingRepository');
const { loadVisibleRequest } = require('./requestService');
const { scoreTutor } = require('./matchingRules');
const AppError = require('../utils/AppError');

async function findMatchingTutors(user, requestId, now = new Date()) {
  const request = await loadVisibleRequest(user, requestId);
  if (request.status !== 'open') {
    throw AppError.conflict('Matches are only available for open requests.');
  }

  const candidates = await matchingRepository.findCandidateTutors({
    subjectId: request.subject_id,
    requestId,
  });

  const requestInfo = {
    helpMode: request.help_mode,
    budget: Number(request.budget),
    deadline: new Date(request.deadline),
  };

  const matches = [];
  for (const c of candidates) {
    const result = scoreTutor(
      { skillLevel: c.skill_level, hourlyRate: Number(c.hourly_rate), availability: c.availability },
      requestInfo,
      now
    );
    if (result) {
      matches.push({
        tutor_id: c.tutor_id,
        anonymous_name: c.anonymous_name,
        hourly_rate: c.hourly_rate,
        skill_level: c.skill_level,
        ...result,
      });
    }
  }

  // Highest score first; ties → cheaper tutor first; then lower id (stable, predictable order).
  matches.sort(
    (a, b) =>
      b.score - a.score ||
      Number(a.hourly_rate) - Number(b.hourly_rate) ||
      Number(a.tutor_id) - Number(b.tutor_id)
  );

  return {
    request_id: request.request_id,
    help_mode: request.help_mode,
    budget: request.budget,
    deadline: request.deadline,
    matches,
  };
}

module.exports = { findMatchingTutors };