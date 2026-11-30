const subjectService = require('../../services/subjectService');
const requestService = require('../../services/requestService');
const matchingService = require('../../services/matchingService');
const assignmentService = require('../../services/assignmentService');
const reviewService = require('../../services/reviewService');
const paymentService = require('../../services/paymentService');
const { validateCreateRequest } = require('../../validators/requestValidators');
const { validateCreateAssignment } = require('../../validators/assignmentValidators');
const {
  toFieldErrors,
  isUserError,
  formNumber,
  toDatetimeLocal,
  fromMulterFile,
  handleAction,
} = require('../../utils/formUtils');

const MIN_LEAD_MS = 30 * 60 * 1000;
const MAX_AHEAD_MS = 90 * 24 * 60 * 60 * 1000;
const ACTIVE_STATUSES = ['offered', 'accepted', 'completed'];

async function renderNewForm(res, { status = 200, errors = {}, values = {} } = {}) {
  const subjects = await subjectService.listSubjects();
  const today = toDatetimeLocal(new Date()).slice(0, 10); // "2026-11-29"
  res.status(status).render('requests/new', {
    title: 'New request',
    subjects,
    errors,
    values,
    minDate: today,
    maxDate: toDatetimeLocal(new Date(Date.now() + MAX_AHEAD_MS)).slice(0, 10),
    minDeadline: toDatetimeLocal(new Date(Date.now() + MIN_LEAD_MS)),
    maxDeadline: toDatetimeLocal(new Date(Date.now() + MAX_AHEAD_MS)),
  });
}

async function showNew(req, res) {
  await renderNewForm(res);
}

async function create(req, res) {
  const values = { ...req.body };
  // Live: the form has a date + two times; build the session start/end as local date-times ("2026-11-30T12:30")
  const isLive = req.body.help_mode === 'live';
  const at = (time) => (req.body.live_date && time ? `${req.body.live_date}T${time}` : undefined);
  const data = {
    subject_id: formNumber(req.body.subject_id),
    description: req.body.description,
    deadline: isLive ? undefined : req.body.deadline,
    budget: formNumber(req.body.budget),
    help_mode: req.body.help_mode,
    session_start: isLive ? at(req.body.live_from) : undefined,
    session_end: isLive ? at(req.body.live_to) : undefined,
  };
  const errors = validateCreateRequest({ body: data });
  if (errors.length > 0) {
    return renderNewForm(res, { status: 400, errors: toFieldErrors(errors), values });
  }
  try {
    const request = await requestService.createHelpRequest(req.user.user_id, {
      subjectId: data.subject_id,
      description: data.description,
      deadline: isLive ? undefined : new Date(data.deadline).toISOString(),
      budget: data.budget,
      helpMode: data.help_mode,
      liveStart: isLive ? new Date(data.session_start).toISOString() : undefined,
      liveEnd: isLive ? new Date(data.session_end).toISOString() : undefined,
    });
    req.flash('success', 'Request created! Attach files or offer it to a tutor below.');
    return res.redirect(`/requests/${request.request_id}`);
  } catch (err) {
    if (isUserError(err)) {
      return renderNewForm(res, { status: err.statusCode, errors: { form: err.message }, values });
    }
    throw err;
  }
}

async function show(req, res) {
  const requestId = Number(req.params.id);
  const request = await requestService.getRequest(req.user, requestId);
  const isOwner = req.user.role === 'student';
  const myAssignments = (await assignmentService.listMyAssignments(req.user))
    .filter((a) => String(a.request_id) === String(requestId));
  const active = myAssignments.find((a) => ACTIVE_STATUSES.includes(a.status)) || null;
  const pastOffers = myAssignments.filter((a) => a !== active);

  let matches = [];
  if (isOwner && request.status === 'open' && !active) {
    ({ matches } = await matchingService.findMatchingTutors(req.user, requestId));
  }

  // After completion: both sides can review each other once
  const reviews = active && active.status === 'completed'
    ? await reviewService.getAssignmentReviews(req.user, active.assignment_id)
    : null;

  // Demo payments: the job's chat opens once the student has paid
  const isPaid = active && ['accepted', 'completed'].includes(active.status) ? await paymentService.isPaid(requestId) : false;

  res.render('requests/show', { title: `Request #${requestId}`, request, isOwner, active, pastOffers, matches, reviews, isPaid,
    split: paymentService.computeSplit(request.budget),
  });
}

async function uploadFiles(req, res) {
  const requestId = Number(req.params.id);
  const files = (req.files || []).map(fromMulterFile);
  await handleAction(req, res, `/requests/${requestId}`,
    () => requestService.attachFiles(req.user, requestId, files),
    `${files.length} file(s) uploaded.`);
}

async function cancel(req, res) {
  const requestId = Number(req.params.id);
  await handleAction(req, res, `/requests/${requestId}`,
    () => requestService.cancelRequest(req.user, requestId),
    'Request cancelled.');
}

async function offer(req, res) {
  const requestId = Number(req.params.id);
  const tutorId = formNumber(req.body.tutor_id);
  const errors = validateCreateAssignment({ body: { tutor_id: tutorId } });
  if (errors.length > 0) {
    req.flash('error', errors[0].message);
    return res.redirect(`/requests/${requestId}`);
  }
  await handleAction(req, res, `/requests/${requestId}`,
    () => assignmentService.offerToTutor(req.user, requestId, tutorId),
    'Offer sent! The tutor can now accept or decline.');
}

module.exports = { showNew, create, show, uploadFiles, cancel, offer };
