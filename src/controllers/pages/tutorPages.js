const tutorService = require('../../services/tutorService');
const subjectService = require('../../services/subjectService');
const { validateTutorProfile, validateSkillLevel } = require('../../validators/tutorValidators');
const { toFieldErrors, isUserError, formNumber, handleAction } = require('../../utils/formUtils');

const DAYS = [
  ['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'],
  ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday'],
];

// { mon: ["18:00-21:00", "09:00-10:00"] }  →  { avail_mon: "18:00-21:00, 09:00-10:00" }  (for the form)
function availabilityToForm(availability = {}) {
  const fields = {};
  for (const [key] of DAYS) fields[`avail_${key}`] = (availability[key] || []).join(', ');
  return fields;
}

// The reverse: one text box per day → the JSON object the validator and service expect.
function availabilityFromForm(body) {
  const availability = {};
  for (const [key] of DAYS) {
    const text = (body[`avail_${key}`] || '').trim();
    if (text) availability[key] = text.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return availability;
}

async function loadProfileOrNull(userId) {
  try {
    return await tutorService.getMyProfile(userId);
  } catch (err) {
    if (isUserError(err)) return null; // 404 = no profile yet
    throw err;
  }
}

async function renderProfile(req, res, { status = 200, errors = {}, values } = {}) {
  const [profile, subjects] = await Promise.all([
    loadProfileOrNull(req.user.user_id),
    subjectService.listSubjects(),
  ]);
  const formValues = values || (profile
    ? {
        bio: profile.bio,
        qualification_summary: profile.qualification_summary,
        hourly_rate: profile.hourly_rate,
        ...availabilityToForm(profile.availability),
      }
    : {});
  res.status(status).render('tutor/profile', {
    title: 'My tutor profile',
    profile,
    subjects,
    days: DAYS,
    errors,
    values: formValues,
  });
}

async function showProfile(req, res) {
  await renderProfile(req, res);
}

async function saveProfile(req, res) {
  const data = {
    bio: (req.body.bio || '').trim() || null,
    qualification_summary: (req.body.qualification_summary || '').trim() || null,
    hourly_rate: formNumber(req.body.hourly_rate),
    availability: availabilityFromForm(req.body),
  };

  // Same validator as PUT /api/tutors/me
  const errors = validateTutorProfile({ body: data });
  if (errors.length > 0) {
    return renderProfile(req, res, { status: 400, errors: toFieldErrors(errors), values: { ...req.body } });
  }

  await tutorService.saveMyProfile(req.user.user_id, {
    bio: data.bio,
    qualificationSummary: data.qualification_summary,
    hourlyRate: data.hourly_rate,
    availability: data.availability,
  });
  req.flash('success', 'Profile saved.');
  res.redirect('/tutor/profile');
}

async function addSubject(req, res) {
  const subjectId = formNumber(req.body.subject_id);
  const skillLevel = formNumber(req.body.skill_level);

  const errors = validateSkillLevel({ body: { skill_level: skillLevel } });
  if (!Number.isInteger(subjectId) || subjectId <= 0) errors.unshift({ message: 'Choose a subject.' });
  if (errors.length > 0) {
    req.flash('error', errors[0].message);
    return res.redirect('/tutor/profile');
  }

  await handleAction(req, res, '/tutor/profile',
    () => tutorService.setSubjectSkill(req.user.user_id, subjectId, skillLevel),
    'Subject saved.');
}

async function removeSubject(req, res) {
  await handleAction(req, res, '/tutor/profile',
    () => tutorService.removeSubject(req.user.user_id, Number(req.params.subjectId)),
    'Subject removed.');
}

module.exports = { showProfile, saveProfile, addSubject, removeSubject };
