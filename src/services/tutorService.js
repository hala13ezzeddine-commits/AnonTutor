const tutorRepository = require('../repositories/tutorRepository');
const subjectRepository = require('../repositories/subjectRepository');
const AppError = require('../utils/AppError');
const reviewRepository = require('../repositories/reviewRepository');

async function getMyProfile(userId) {
  const profile = await tutorRepository.findProfileByUserId(userId);
  if (!profile) throw AppError.notFound('You have not created a tutor profile yet.');

  const subjects = await tutorRepository.findSubjectsByTutorId(userId);
  return { ...profile, subjects };
}

async function saveMyProfile(userId, { bio, qualificationSummary, hourlyRate, availability }) {
  await tutorRepository.upsertProfile({ userId, bio, qualificationSummary, hourlyRate, availability });
  return getMyProfile(userId);
}

async function setSubjectSkill(userId, subjectId, skillLevel) {
  const profile = await tutorRepository.findProfileByUserId(userId);
  if (!profile) throw AppError.conflict('Create your tutor profile before adding subjects.');

  const subject = await subjectRepository.findById(subjectId);
  if (!subject) throw AppError.notFound('Subject not found.');

  await tutorRepository.upsertTutorSubject({ tutorId: userId, subjectId, skillLevel });
  return tutorRepository.findSubjectsByTutorId(userId);
}

async function removeSubject(userId, subjectId) {
  const removed = await tutorRepository.deleteTutorSubject({ tutorId: userId, subjectId });
  if (!removed) throw AppError.notFound('You do not teach this subject.');

  return tutorRepository.findSubjectsByTutorId(userId);
}

async function getPublicProfile(tutorId) {
  const profile = await tutorRepository.findPublicProfile(tutorId);
  if (!profile) throw AppError.notFound('Tutor not found.');

  const [subjects, rating] = await Promise.all([
    tutorRepository.findSubjectsByTutorId(tutorId),
    reviewRepository.summaryForTutor(tutorId),
  ]);
  return { ...profile, subjects, rating };
}

module.exports = { getMyProfile, saveMyProfile, setSubjectSkill, removeSubject, getPublicProfile };