const express = require('express');
const authController = require('../controllers/authController');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { validateRegister, validateLogin } = require('../validators/authValidators');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/register', validate(validateRegister), asyncHandler(authController.register));
router.post('/login', validate(validateLogin), asyncHandler(authController.login));
router.post('/logout', asyncHandler(authController.logout));
router.get('/me', requireAuth, asyncHandler(authController.me));
module.exports = router;