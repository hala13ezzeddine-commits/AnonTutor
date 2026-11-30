const requestService = require('../../services/requestService');
const assignmentService = require('../../services/assignmentService');
const tutorService = require('../../services/tutorService');
const reviewService = require('../../services/reviewService');
const adminService = require('../../services/adminService');
const adminLibraryService = require('../../services/adminLibraryService');
const auditService = require('../../services/auditService');
const paymentService = require('../../services/paymentService');
const { isUserError } = require('../../utils/formUtils');

// One URL (/dashboard), a different page for each role.
async function show(req, res) {
  if (req.user.role === 'student') return showStudent(req, res);
  if (req.user.role === 'tutor') return showTutor(req, res);
  return showAdmin(req, res);
}

async function showStudent(req, res) {
  const [requests, assignments] = await Promise.all([
    requestService.listMyRequests(req.user.user_id),
    assignmentService.listMyAssignments(req.user),
  ]);
  const activeJobs = assignments.filter((a) => a.status === 'accepted');
  res.render('dashboard/student', { title: 'My dashboard', requests, activeJobs });
}

async function showTutor(req, res) {
  const assignments = await assignmentService.listMyAssignments(req.user);

  // No profile yet is normal for a new tutor: show a reminder instead of an error.
  let profile = null;
  try {
    profile = await tutorService.getMyProfile(req.user.user_id);
  } catch (err) {
    if (!isUserError(err)) throw err;
  }

  const rating = await reviewService.getTutorRating(req.user.user_id, 3);

  res.render('dashboard/tutor', {
    title: 'Tutor dashboard',
    profile,
    rating,
    offers: assignments.filter((a) => a.status === 'offered'),
    jobs: assignments.filter((a) => a.status === 'accepted'),
    history: assignments.filter((a) => !['offered', 'accepted'].includes(a.status)).slice(0, 10),
  });
}

async function showAdmin(req, res) {
  const [stats, pendingMaterials, auditLog, payouts] = await Promise.all([
    adminService.getStats(),
    adminLibraryService.listMaterialsForReview('pending'),
    auditService.listAuditLog({ limit: 15 }),
    paymentService.getAdminPayouts(),
  ]);
  res.render('dashboard/admin', {
    title: 'Admin dashboard', stats, pendingMaterials, auditLog, payoutsOwed: payouts.totals.owed_to_tutors,
  });
}

module.exports = { show };
