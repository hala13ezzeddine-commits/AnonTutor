const { withTransaction } = require('../config/db');
const universityRepository = require('../repositories/universityRepository');
const courseRepository = require('../repositories/courseRepository');
const materialRepository = require('../repositories/materialRepository');
const auditService = require('./auditService');
const { toMaterialResponse } = require('./libraryService');
const AppError = require('../utils/AppError');

// Which statuses each review decision may come from.
// "rejected" from "approved" = taking down a material that turned out to be a problem.
const REVIEW_TRANSITIONS = {
  approved: ['pending'],
  rejected: ['pending', 'approved'],
};

// "csis 228" → "CSIS228": one spelling per course code.
function normalizeCourseCode(code) {
  return code.toUpperCase().replace(/\s+/g, '');
}

async function createUniversity(admin, name) {
  const cleanName = name.trim();
  if (await universityRepository.findByName(cleanName)) {
    throw AppError.conflict('This university already exists.');
  }

  return withTransaction(async (client) => {
    const university = await universityRepository.create(cleanName, client);
    await auditService.recordAdminAction(client, {
      adminId: admin.user_id,
      action: 'university.create',
      entityType: 'university',
      entityId: university.university_id,
      details: { name: cleanName },
    });
    return university;
  });
}

async function createCourse(admin, { universityId, courseCode, title }) {
  if (!(await universityRepository.findById(universityId))) {
    throw AppError.notFound('University not found.');
  }
  const code = normalizeCourseCode(courseCode);
  if (await courseRepository.findByCode({ universityId, courseCode: code })) {
    throw AppError.conflict(`${code} already exists at this university.`);
  }

  return withTransaction(async (client) => {
    const course = await courseRepository.create({ universityId, courseCode: code, title: title.trim() }, client);
    await auditService.recordAdminAction(client, {
      adminId: admin.user_id,
      action: 'course.create',
      entityType: 'course',
      entityId: course.course_id,
      details: { university_id: universityId, course_code: code },
    });
    return course;
  });
}

async function listMaterialsForReview(status) {
  const materials = await materialRepository.findByStatus(status);
  return materials.map(toMaterialResponse);
}

async function reviewMaterial(admin, materialId, { status, note }) {
  const material = await materialRepository.findById(materialId);
  if (!material) throw AppError.notFound('Material not found.');

  const allowedFrom = REVIEW_TRANSITIONS[status];
  if (!allowedFrom.includes(material.status)) {
    throw AppError.conflict(`A ${material.status} material cannot be ${status}.`);
  }

  await withTransaction(async (client) => {
    const changed = await materialRepository.review(
      { materialId, fromStatuses: allowedFrom, toStatus: status, reviewerId: admin.user_id, note: note ?? null },
      client
    );
    if (!changed) throw AppError.conflict('This material was just reviewed by someone else.');

    await auditService.recordAdminAction(client, {
      adminId: admin.user_id,
      action: status === 'approved' ? 'material.approve' : 'material.reject',
      entityType: 'material',
      entityId: materialId,
      details: { from: material.status, note: note ?? null },
    });
  });

  return toMaterialResponse(await materialRepository.findById(materialId));
}

module.exports = { createUniversity, createCourse, listMaterialsForReview, reviewMaterial };