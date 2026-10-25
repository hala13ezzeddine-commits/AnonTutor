const express = require('express');
const libraryController = require('../controllers/libraryController');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { uploadMaterialFile } = require('../config/upload');
const { validateIdParam } = require('../validators/commonValidators');
const {
  validateCourseQuery,
  validateMaterialQuery,
  validateMaterialUpload,
} = require('../validators/libraryValidators');

const router = express.Router();

router.get('/universities', requireAuth, asyncHandler(libraryController.listUniversities));
router.get('/courses', requireAuth, validate(validateCourseQuery), asyncHandler(libraryController.listCourses));
router.get('/materials', requireAuth, validate(validateMaterialQuery), asyncHandler(libraryController.listMaterials));
router.get('/materials/mine', requireAuth, asyncHandler(libraryController.listMine));
router.post(
  '/materials',
  requireAuth,
  requireRole('student'),
  uploadMaterialFile,
  validate(validateMaterialUpload),
  asyncHandler(libraryController.submit)
);
router.get(
  '/materials/:id/download',
  requireAuth,
  validate(validateIdParam),
  asyncHandler(libraryController.download)
);

module.exports = router;