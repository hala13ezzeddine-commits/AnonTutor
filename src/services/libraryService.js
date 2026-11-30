const universityRepository = require('../repositories/universityRepository');
const courseRepository = require('../repositories/courseRepository');
const materialRepository = require('../repositories/materialRepository');
const AppError = require('../utils/AppError');
const moderationService = require('./moderationService');
const { matchesSignature, stripImageMetadata } = require('../utils/fileUtils');
const path = require('path');
const { MATERIAL_UPLOAD_DIR } = require('../config/upload');
// Never expose who uploaded (id) or where the file lives on disk.
function toMaterialResponse(material) {
  // eslint-disable-next-line no-unused-vars
  const { uploader_id, storage_key, ...rest } = material;
  return rest;
}

async function listUniversities() {
  return universityRepository.findAll();
}

async function listCourses(universityId) {
  if (universityId && !(await universityRepository.findById(universityId))) {
    throw AppError.notFound('University not found.');
  }
  return courseRepository.findAll({ universityId });
}

async function listApprovedMaterials(courseId) {
  if (!(await courseRepository.findById(courseId))) {
    throw AppError.notFound('Course not found.');
  }
  const materials = await materialRepository.findApprovedByCourse(courseId);
  return materials.map(toMaterialResponse);
}

async function listMyMaterials(userId) {
  const materials = await materialRepository.findByUploader(userId);
  return materials.map(toMaterialResponse);
}

// file: { path, originalName, storageKey, mimeType, sizeBytes } (already saved by multer)
// If anything throws, the error handler deletes the file from disk.
async function submitMaterial(user, { courseId, title, description, file }) {
  if (!(await courseRepository.findById(courseId))) {
    throw AppError.notFound('Course not found.');
  }
  if (!(await matchesSignature(file.path, file.mimeType))) {
    throw AppError.badRequest(`"${file.originalName}" is not a valid ${file.mimeType} file.`);
  }

  // Title and description become public once approved: one check for both.
  await moderationService.assertAllowed([title, description].filter(Boolean).join('\n'), {
    where: 'the title or description',
  });

  // Remove hidden metadata (e.g. GPS location in photos) before saving
  const cleanedSize = await stripImageMetadata(file.path, file.mimeType);

  const materialId = await materialRepository.create({
    courseId,
    uploaderId: user.user_id,
    title: title.trim(),
    description: description ? description.trim() : null,
    fileName: file.originalName.split(/[\\/]/).pop().slice(0, 255) || 'file',
    storageKey: file.storageKey,
    mimeType: file.mimeType,
    sizeBytes: cleanedSize ?? file.sizeBytes,
  });

  return toMaterialResponse(await materialRepository.findById(materialId));
}

// Approved: any logged-in user. Pending/rejected: only the uploader or an admin.
async function getMaterialFile(user, materialId) {
  const material = await materialRepository.findById(materialId);
  const isOwner = material && String(material.uploader_id) === String(user.user_id);
  const canSee = material && (material.status === 'approved' || isOwner || user.role === 'admin');

  if (!canSee) throw AppError.notFound('Material not found.');

  return {
    absolutePath: path.join(MATERIAL_UPLOAD_DIR, material.storage_key),
    fileName: material.file_name,
  };
}

module.exports = {
  toMaterialResponse,
  listUniversities,
  listCourses,
  listApprovedMaterials,
  listMyMaterials,
  submitMaterial,
  getMaterialFile,
};