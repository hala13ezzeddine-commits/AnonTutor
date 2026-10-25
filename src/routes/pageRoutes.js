const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const pageLocals = require('../middleware/pageLocals');
const { requireAuth } = require('../middleware/auth');
const authPages = require('../controllers/pages/authPages');
const dashboardPages = require('../controllers/pages/dashboardPages');

const router = express.Router();

// Current user + flash for every page.
router.use(pageLocals);

router.get('/', authPages.home);
router.get('/login', authPages.showLogin);
router.post('/login', asyncHandler(authPages.login));
router.get('/register', authPages.showRegister);
router.post('/register', asyncHandler(authPages.register));
router.post('/logout', asyncHandler(authPages.logout));

router.get('/dashboard', requireAuth, dashboardPages.show);

module.exports = router;