const express = require('express');
const tutorController = require('../controllers/tutorController');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateIdParam, validatePositiveIntParam } = require('../validators/commonValidators');
const { validateTutorProfile, validateSkillLevel } = require('../validators/tutorValidators');

const router = express.Router();
const tutorOnly = [requireAuth, requireRole('tutor')];
const validateSubjectIdParam = validatePositiveIntParam('subjectId');

// "me" routes MUST come before "/:id", or Express would treat "me" as an id.
router.get('/me', tutorOnly, asyncHandler(tutorController.getMyProfile));
router.put('/me', tutorOnly, validate(validateTutorProfile), asyncHandler(tutorController.saveMyProfile));
router.put(
  '/me/subjects/:subjectId',
  tutorOnly,
  validate(validateSubjectIdParam),
  validate(validateSkillLevel),
  asyncHandler(tutorController.setSubject)
);
router.delete(
  '/me/subjects/:subjectId',
  tutorOnly,
  validate(validateSubjectIdParam),
  asyncHandler(tutorController.removeSubject)
);

// Public profile: any logged-in user.
router.get('/:id', requireAuth, validate(validateIdParam), asyncHandler(tutorController.getPublicProfile));

module.exports = router;