const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const pageLocals = require('../middleware/pageLocals');
const pageUpload = require('../middleware/pageUpload');
const { requireAuth, requireRole } = require('../middleware/auth');
const { uploadRequestFiles, uploadMaterialFile } = require('../config/upload');
const authPages = require('../controllers/pages/authPages');
const dashboardPages = require('../controllers/pages/dashboardPages');
const requestPages = require('../controllers/pages/requestPages');
const assignmentPages = require('../controllers/pages/assignmentPages');
const tutorPages = require('../controllers/pages/tutorPages');
const chatPages = require('../controllers/pages/chatPages');
const libraryPages = require('../controllers/pages/libraryPages');
const adminPages = require('../controllers/pages/adminPages');
const paymentPages = require('../controllers/pages/paymentPages');

const router = express.Router();

// Current user + flash for every page.
router.use(pageLocals);

// Any page URL with :id or :subjectId must contain a positive integer, or it is simply "not found".
function positiveIdParam(req, res, next, value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) return next(AppError.notFound('Page not found.'));
  next();
}
router.param('id', positiveIdParam);
router.param('subjectId', positiveIdParam);

const studentOnly = [requireAuth, requireRole('student')];
const tutorOnly = [requireAuth, requireRole('tutor')];
const adminOnly = [requireAuth, requireRole('admin')];

// ---------- Public (14A) ----------
router.get('/', authPages.home);
router.get('/login', authPages.showLogin);
router.post('/login', asyncHandler(authPages.login));
router.get('/register', authPages.showRegister);
router.post('/register', asyncHandler(authPages.register));
router.post('/logout', asyncHandler(authPages.logout));

// ---------- Dashboard: one URL, a page per role ----------
router.get('/dashboard', requireAuth, asyncHandler(dashboardPages.show));

// ---------- Student requests (14B). "/requests/new" MUST come before "/requests/:id" ----------
router.get('/requests/new', studentOnly, asyncHandler(requestPages.showNew));
router.post('/requests', studentOnly, asyncHandler(requestPages.create));
router.get('/requests/:id', requireAuth, asyncHandler(requestPages.show));
router.post(
  '/requests/:id/files',
  studentOnly,
  pageUpload(uploadRequestFiles, (req) => `/requests/${req.params.id}`),
  asyncHandler(requestPages.uploadFiles)
);
router.post('/requests/:id/cancel', studentOnly, asyncHandler(requestPages.cancel));
router.post('/requests/:id/offer', studentOnly, asyncHandler(requestPages.offer));
router.get('/requests/:id/pay', studentOnly, asyncHandler(paymentPages.checkout)); // demo payments
router.post('/requests/:id/pay', studentOnly, asyncHandler(paymentPages.pay));

// ---------- Assignments: accept / decline / withdraw / complete (14B), chat (14D) ----------
router.post('/assignments/:id/status', requireAuth, requireRole('student', 'tutor'), asyncHandler(assignmentPages.changeStatus));
router.post('/assignments/:id/reviews', requireAuth, requireRole('student', 'tutor'), asyncHandler(assignmentPages.addReview));
router.get('/assignments/:id/chat', requireAuth, requireRole('student', 'tutor'), asyncHandler(chatPages.show));

// ---------- Tutor profile (14C) ----------
router.get('/tutor/profile', tutorOnly, asyncHandler(tutorPages.showProfile));
router.get('/tutor/earnings', tutorOnly, asyncHandler(paymentPages.earnings));
router.post('/tutor/profile', tutorOnly, asyncHandler(tutorPages.saveProfile));
router.post('/tutor/subjects', tutorOnly, asyncHandler(tutorPages.addSubject));
router.post('/tutor/subjects/:subjectId/remove', tutorOnly, asyncHandler(tutorPages.removeSubject));

// ---------- Library (14E) ----------
router.get('/library', requireAuth, asyncHandler(libraryPages.show));
router.post(
  '/library/materials',
  studentOnly,
  pageUpload(uploadMaterialFile, () => '/library'),
  asyncHandler(libraryPages.upload)
);

// ---------- Admin (14F) ----------
router.post('/admin/materials/:id/review', adminOnly, asyncHandler(adminPages.reviewMaterial));
router.get('/admin/payments', adminOnly, asyncHandler(paymentPages.adminPayments));
router.post('/admin/payments/:id/payout', adminOnly, asyncHandler(paymentPages.recordPayout));
router.get('/admin/users', adminOnly, asyncHandler(adminPages.showUsers));
router.get('/admin/reports', adminOnly, asyncHandler(adminPages.showReports));
router.post('/admin/reports/:id/resolve', adminOnly, asyncHandler(adminPages.resolveReport));
router.post('/admin/users/:id/status', adminOnly, asyncHandler(adminPages.setUserStatus));
router.get('/admin/catalog', adminOnly, asyncHandler(adminPages.showCatalog));
router.post('/admin/universities', adminOnly, asyncHandler(adminPages.createUniversity));
router.post('/admin/courses', adminOnly, asyncHandler(adminPages.createCourse));
router.post('/admin/subjects', adminOnly, asyncHandler(adminPages.createSubject));

module.exports = router;
