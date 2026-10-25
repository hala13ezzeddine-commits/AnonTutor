const subjectRepository = require('../repositories/subjectRepository');
const AppError = require('../utils/AppError');

async function listSubjects() {
  return subjectRepository.findAll();
}

async function getSubject(subjectId) {
  const subject = await subjectRepository.findById(subjectId);
  if (!subject) throw AppError.notFound('Subject not found.');
  return subject;
}

async function createSubject(name) {
  const cleanName = name.trim();

  const existing = await subjectRepository.findByName(cleanName);
  if (existing) throw AppError.conflict('A subject with this name already exists.');

  return subjectRepository.create(cleanName);
}

module.exports = { listSubjects, getSubject, createSubject };