const express = require('express');
const reportController = require('../controllers/reportController');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateCreateReport } = require('../validators/reportValidators');

const router = express.Router();

// Students and tutors report a message, a material, or the other person of a job
router.post('/', requireAuth, requireRole('student', 'tutor'), validate(validateCreateReport), asyncHandler(reportController.create));

module.exports = router;
