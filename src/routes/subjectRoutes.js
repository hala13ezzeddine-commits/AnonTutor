const express = require('express');
const subjectController = require('../controllers/subjectController');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { validateIdParam } = require('../validators/commonValidators');
const { validateCreateSubject } = require('../validators/subjectValidators');
const { requireAuth, requireRole } = require('../middleware/auth');
const router = express.Router();

router.get('/', asyncHandler(subjectController.list));
router.get('/:id', validate(validateIdParam), asyncHandler(subjectController.getOne));
router.post(
  '/',
  requireAuth,
  requireRole('admin'),
  validate(validateCreateSubject),
  asyncHandler(subjectController.create)
);

module.exports = router;