const adminService = require('../../services/adminService');
const adminLibraryService = require('../../services/adminLibraryService');
const libraryService = require('../../services/libraryService');
const subjectService = require('../../services/subjectService');
const reportService = require('../../services/reportService');
const { validateResolveReport, STATUSES: REPORT_STATUSES } = require('../../validators/reportValidators');
const { validateMaterialReview, validateUniversity, validateCourse } = require('../../validators/libraryValidators');
const { validateUserStatus } = require('../../validators/adminValidators');
const { validateCreateSubject } = require('../../validators/subjectValidators');
const { formNumber, handleAction, isUserError } = require('../../utils/formUtils');
const { disconnectUser } = require('../../sockets/socketUtils');

const ROLES = ['student', 'tutor', 'admin'];

// Empty form text → undefined, so "optional" works the same as in the JSON API.
const optionalText = (value) => (typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined);

// ---------- Material review (from the admin dashboard) ----------
async function reviewMaterial(req, res) {
  const body = { status: req.body.status, note: optionalText(req.body.note) };
  const errors = validateMaterialReview({ body });
  if (errors.length > 0) {
    req.flash('error', errors[0].message);
    return res.redirect('/dashboard');
  }
  await handleAction(req, res, '/dashboard',
    () => adminLibraryService.reviewMaterial(req.user, Number(req.params.id), body),
    body.status === 'approved' ? 'Material approved and published.' : 'Material rejected.');
}

// ---------- Users ----------
async function showUsers(req, res) {
  const role = ROLES.includes(req.query.role) ? req.query.role : undefined;
  const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 100) : '';
  const users = await adminService.listUsers({ role, search });
  res.render('admin/users', { title: 'Users', users, filters: { role: role || '', search } });
}

async function setUserStatus(req, res) {
  const userId = Number(req.params.id);
  const body = {
    is_active: { true: true, false: false }[req.body.is_active] ?? req.body.is_active,
    reason: optionalText(req.body.reason),
  };

  const errors = validateUserStatus({ body });
  if (errors.length > 0) {
    req.flash('error', errors[0].message);
    return res.redirect('/admin/users');
  }

  try {
    const user = await adminService.setUserActive(req.user, userId, { isActive: body.is_active, reason: body.reason });
    if (!user.is_active) await disconnectUser(req.app.get('io'), userId); // close their open chats now
    req.flash('success', `${user.anonymous_name} was ${user.is_active ? 'reactivated' : 'deactivated'}.`);
  } catch (err) {
    if (!isUserError(err)) throw err;
    req.flash('error', err.message);
  }
  res.redirect('/admin/users');
}

// ---------- Catalog: universities, courses, subjects ----------
async function showCatalog(req, res) {
  const [universities, courses, subjects] = await Promise.all([
    libraryService.listUniversities(),
    libraryService.listCourses(null),
    subjectService.listSubjects(),
  ]);
  res.render('admin/catalog', { title: 'Catalog', universities, courses, subjects });
}

async function createUniversity(req, res) {
  const errors = validateUniversity(req);
  if (errors.length > 0) {
    req.flash('error', errors[0].message);
    return res.redirect('/admin/catalog');
  }
  await handleAction(req, res, '/admin/catalog',
    () => adminLibraryService.createUniversity(req.user, req.body.name),
    'University added.');
}

async function createCourse(req, res) {
  const body = {
    university_id: formNumber(req.body.university_id),
    course_code: req.body.course_code,
    title: req.body.title,
  };
  const errors = validateCourse({ body });
  if (errors.length > 0) {
    req.flash('error', errors[0].message);
    return res.redirect('/admin/catalog');
  }
  await handleAction(req, res, '/admin/catalog',
    () => adminLibraryService.createCourse(req.user, {
      universityId: body.university_id,
      courseCode: body.course_code,
      title: body.title,
    }),
    'Course added.');
}

async function createSubject(req, res) {
  const errors = validateCreateSubject(req);
  if (errors.length > 0) {
    req.flash('error', errors[0].message);
    return res.redirect('/admin/catalog');
  }
  await handleAction(req, res, '/admin/catalog',
    () => subjectService.createSubject(req.user, req.body.name),
    'Subject added.');
}

// ---------- Reports ----------
async function showReports(req, res) {
  const status = REPORT_STATUSES.includes(req.query.status) ? req.query.status : 'open';
  const reports = await reportService.listReports(status);
  res.render('admin/reports', { title: 'Reports', reports, status });
}

const REPORT_MESSAGES = {
  dismiss: 'Report dismissed.',
  resolve: 'Report marked as resolved.',
  hide_message: 'Message hidden and report resolved.',
  reject_material: 'Material taken down and report resolved.',
  deactivate_user: 'User deactivated and report resolved.',
};

async function resolveReport(req, res) {
  const body = { action: req.body.action, note: optionalText(req.body.note) };
  const errors = validateResolveReport({ body }); // same validator as PATCH /api/admin/reports/:id
  if (errors.length > 0) {
    req.flash('error', errors[0].message);
    return res.redirect('/admin/reports');
  }
  try {
    const { deactivatedUserId } = await reportService.resolveReport(req.user, Number(req.params.id), body);
    if (deactivatedUserId) await disconnectUser(req.app.get('io'), deactivatedUserId);
    req.flash('success', REPORT_MESSAGES[body.action]);
  } catch (err) {
    if (!isUserError(err)) throw err;
    req.flash('error', err.message);
  }
  res.redirect('/admin/reports');
}

module.exports = {
  showReports,
  resolveReport,
  reviewMaterial,
  showUsers,
  setUserStatus,
  showCatalog,
  createUniversity,
  createCourse,
  createSubject,
};
