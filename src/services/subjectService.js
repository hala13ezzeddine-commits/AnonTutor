const { withTransaction } = require('../config/db');
const subjectRepository = require('../repositories/subjectRepository');
const auditService = require('./auditService');
const AppError = require('../utils/AppError');

async function listSubjects() {
  return subjectRepository.findAll();
}

async function getSubject(subjectId) {
  const subject = await subjectRepository.findById(subjectId);
  if (!subject) throw AppError.notFound('Subject not found.');
  return subject;
}

// Admin only. The subject and its audit-log row are saved together (one transaction).
async function createSubject(admin, name) {
  const cleanName = name.trim();

  const existing = await subjectRepository.findByName(cleanName);
  if (existing) throw AppError.conflict('A subject with this name already exists.');

  return withTransaction(async (client) => {
    const subject = await subjectRepository.create(cleanName, client);
    await auditService.recordAdminAction(client, {
      adminId: admin.user_id,
      action: 'subject.create',
      entityType: 'subject',
      entityId: subject.subject_id,
      details: { name: cleanName },
    });
    return subject;
  });
}

module.exports = { listSubjects, getSubject, createSubject };