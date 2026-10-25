const express = require('express');
const adminLibraryController = require('../controllers/adminLibraryController');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateIdParam } = require('../validators/commonValidators');
const {
  validateUniversity,
  validateCourse,
  validateReviewQueueQuery,
  validateMaterialReview,
} = require('../validators/libraryValidators');

const router = express.Router();

// Every route below requires a logged-in admin.
router.use(requireAuth, requireRole('admin'));

router.post('/universities', validate(validateUniversity), asyncHandler(adminLibraryController.createUniversity));
router.post('/courses', validate(validateCourse), asyncHandler(adminLibraryController.createCourse));
router.get('/materials', validate(validateReviewQueueQuery), asyncHandler(adminLibraryController.listForReview));
router.patch(
  '/materials/:id/review',
  validate(validateIdParam),
  validate(validateMaterialReview),
  asyncHandler(adminLibraryController.review)
);

module.exports = router;