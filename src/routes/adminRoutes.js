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
const adminController = require('../controllers/adminController');
const {
  validateUserListQuery,
  validateUserStatus,
  validateMessageVisibility,
  validateAuditQuery,
} = require('../validators/adminValidators');

const reportController = require('../controllers/reportController');
const { validateResolveReport, validateReportQuery } = require('../validators/reportValidators');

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
router.get('/stats', asyncHandler(adminController.getStats));
router.get('/users', validate(validateUserListQuery), asyncHandler(adminController.listUsers));
router.patch(
  '/users/:id/status',
  validate(validateIdParam),
  validate(validateUserStatus),
  asyncHandler(adminController.setUserStatus)
);
router.patch(
  '/messages/:id/visibility',
  validate(validateIdParam),
  validate(validateMessageVisibility),
  asyncHandler(adminController.setMessageVisibility)
);
router.get('/audit-log', validate(validateAuditQuery), asyncHandler(adminController.listAuditLog));
// Reports
router.get('/reports', validate(validateReportQuery), asyncHandler(reportController.list));
router.patch('/reports/:id', validate(validateIdParam), validate(validateResolveReport), asyncHandler(reportController.resolve));

module.exports = router;