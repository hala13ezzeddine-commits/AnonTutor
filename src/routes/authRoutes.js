const express = require('express');
const authController = require('../controllers/authController');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { validateRegister } = require('../validators/authValidators');

const router = express.Router();

router.post('/register', validate(validateRegister), asyncHandler(authController.register));

module.exports = router;