const tutorService = require('../services/tutorService');

async function getMyProfile(req, res) {
  const profile = await tutorService.getMyProfile(req.user.user_id);
  res.json({ data: profile });
}

async function saveMyProfile(req, res) {
  const profile = await tutorService.saveMyProfile(req.user.user_id, {
    bio: req.body.bio ?? null,
    qualificationSummary: req.body.qualification_summary ?? null,
    hourlyRate: req.body.hourly_rate,
    availability: req.body.availability,
  });
  res.json({ data: profile });
}

async function setSubject(req, res) {
  const subjects = await tutorService.setSubjectSkill(
    req.user.user_id,
    Number(req.params.subjectId),
    req.body.skill_level
  );
  res.json({ data: subjects });
}

async function removeSubject(req, res) {
  const subjects = await tutorService.removeSubject(req.user.user_id, Number(req.params.subjectId));
  res.json({ data: subjects });
}

async function getPublicProfile(req, res) {
  const profile = await tutorService.getPublicProfile(Number(req.params.id));
  res.json({ data: profile });
}

module.exports = { getMyProfile, saveMyProfile, setSubject, removeSubject, getPublicProfile };