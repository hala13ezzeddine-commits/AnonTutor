const path = require('path');
const requestRepository = require('../repositories/requestRepository');
const requestFileRepository = require('../repositories/requestFileRepository');
const subjectRepository = require('../repositories/subjectRepository');
const AppError = require('../utils/AppError');
const moderationService = require('./moderationService');
const { matchesSignature, deleteFiles, stripImageMetadata } = require('../utils/fileUtils');
const { UPLOAD_DIR, MAX_FILES_PER_REQUEST } = require('../config/upload');
const { withTransaction } = require('../config/db');
const assignmentRepository = require('../repositories/assignmentRepository');
// Who may see a request: its student or an admin. (Tutors are added in Category 8.)

// Removes student_id from responses: other users must never learn who the student is.
function toResponse(request, files) {
  // eslint-disable-next-line no-unused-vars
  const { student_id, ...rest } = request;
  return files ? { ...rest, files } : rest;
}

// Who may see a request: its student, an admin, or a tutor with an offer/job on it.
async function canView(user, request) {
  if (user.role === 'admin') return true;
  if (String(request.student_id) === String(user.user_id)) return true;
  if (user.role === 'tutor') {
    return assignmentRepository.existsActiveForTutor({
      requestId: request.request_id,
      tutorId: user.user_id,
    });
  }
  return false;
}

async function loadVisibleRequest(user, requestId) {
  const request = await requestRepository.findById(requestId);
  if (!request || !(await canView(user, request))) {
    throw AppError.notFound('Request not found.');
  }
  return request;
}

// Live requests are scheduled sessions: the slot is stored, and the deadline is the session start
// (if no tutor has accepted by then, the expiry job marks the request expired).
async function createHelpRequest(studentId, { subjectId, description, deadline, budget, helpMode, liveStart, liveEnd }) {
  const subject = await subjectRepository.findById(subjectId);
  if (!subject) throw AppError.notFound('Subject not found.');

  // Tutors will read the description: keep it anonymous and appropriate.
  await moderationService.assertAllowed(description, { where: 'your description' });

  const requestId = await requestRepository.create({
    studentId,
    subjectId,
    description: description.trim(),
    deadline: helpMode === 'live' ? liveStart : deadline,
    budget,
    helpMode,
    liveStart: helpMode === 'live' ? liveStart : null,
    liveEnd: helpMode === 'live' ? liveEnd : null,
  });

  const request = await requestRepository.findById(requestId);
  return toResponse(request, []);
}

async function getRequest(user, requestId) {
  const request = await loadVisibleRequest(user, requestId);
  const files = await requestFileRepository.findByRequest(requestId);
  return toResponse(request, files);
}

async function listMyRequests(studentId) {
  const requests = await requestRepository.findByStudent(studentId);
  return requests.map((r) => toResponse(r));
}

async function cancelRequest(user, requestId) {
  await loadVisibleRequest(user, requestId);

  await withTransaction(async (client) => {
    const changed = await requestRepository.updateStatus(
      { requestId, fromStatus: 'open', toStatus: 'cancelled' },
      client
    );
    if (!changed) throw AppError.conflict('Only open requests can be cancelled.');

    await assignmentRepository.cancelOpenOffers(requestId, client);
  });

  return getRequest(user, requestId);
}

// files: [{ path, originalName, storageKey, mimeType, sizeBytes }] (already saved on disk by multer)
async function attachFiles(user, requestId, files) {
  try {
    if (files.length === 0) {
      throw AppError.badRequest('Attach at least one file in the "files" field.');
    }

    const request = await loadVisibleRequest(user, requestId);
    if (String(request.student_id) !== String(user.user_id)) {
      throw AppError.notFound('Request not found.');
    }
    if (request.status !== 'open') {
      throw AppError.conflict('Files can only be added while the request is open.');
    }

    const existing = await requestFileRepository.countByRequest(requestId);
    if (existing + files.length > MAX_FILES_PER_REQUEST) {
      throw AppError.conflict(`A request can have at most ${MAX_FILES_PER_REQUEST} files.`);
    }

    for (const file of files) {
      if (!(await matchesSignature(file.path, file.mimeType))) {
        throw AppError.badRequest(`"${file.originalName}" is not a valid ${file.mimeType} file.`);
      }
    }

    // Remove hidden metadata (e.g. GPS location in photos) before saving
    for (const file of files) {
      const cleanedSize = await stripImageMetadata(file.path, file.mimeType);
      if (cleanedSize !== null) file.sizeBytes = cleanedSize;
    }

    await requestFileRepository.createMany(
      requestId,
      files.map((f) => ({
        fileName: f.originalName.split(/[\\/]/).pop().slice(0, 255) || 'file',
        storageKey: f.storageKey,
        mimeType: f.mimeType,
        sizeBytes: f.sizeBytes,
      }))
    );
  } catch (err) {
    await deleteFiles(files.map((f) => f.path));
    throw err;
  }

  return getRequest(user, requestId);
}

async function getFileForDownload(user, requestId, fileId) {
  await loadVisibleRequest(user, requestId);

  const file = await requestFileRepository.findForDownload({ fileId, requestId });
  if (!file) throw AppError.notFound('File not found.');

  return { absolutePath: path.join(UPLOAD_DIR, file.storage_key), fileName: file.file_name };
}

async function expireOverdueRequests() {
  return requestRepository.expireOverdue();
}

module.exports = {
  createHelpRequest,
  getRequest,
  listMyRequests,
  cancelRequest,
  attachFiles,
  getFileForDownload,
  expireOverdueRequests,
  loadVisibleRequest,
};