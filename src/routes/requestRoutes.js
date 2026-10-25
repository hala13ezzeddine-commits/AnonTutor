const express = require('express');
const requestController = require('../controllers/requestController');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { uploadRequestFiles } = require('../config/upload');
const { validateIdParam, validatePositiveIntParam } = require('../validators/commonValidators');
const { validateCreateRequest, validateStatusChange } = require('../validators/requestValidators');
const matchingController = require('../controllers/matchingController');
const assignmentController = require('../controllers/assignmentController');
const { validateCreateAssignment } = require('../validators/assignmentValidators');

const router = express.Router();
const studentOnly = [requireAuth, requireRole('student')];
const validateFileIdParam = validatePositiveIntParam('fileId');

router.post('/', studentOnly, validate(validateCreateRequest), asyncHandler(requestController.create));
router.get('/mine', studentOnly, asyncHandler(requestController.listMine));
router.get('/:id', requireAuth, validate(validateIdParam), asyncHandler(requestController.getOne));
router.get(
  '/:id/matches',
  requireAuth,
  requireRole('student', 'admin'),
  validate(validateIdParam),
  asyncHandler(matchingController.getMatches)
);
router.post(
  '/:id/assignments',
  studentOnly,
  validate(validateIdParam),
  validate(validateCreateAssignment),
  asyncHandler(assignmentController.offer)
);
router.patch(
  '/:id/status',
  studentOnly,
  validate(validateIdParam),
  validate(validateStatusChange),
  asyncHandler(requestController.changeStatus)
);
router.post(
  '/:id/files',
  studentOnly,
  validate(validateIdParam),
  uploadRequestFiles,
  asyncHandler(requestController.uploadFiles)
);
router.get(
  '/:id/files/:fileId',
  requireAuth,
  validate(validateIdParam),
  validate(validateFileIdParam),
  asyncHandler(requestController.downloadFile)
);

module.exports = router;