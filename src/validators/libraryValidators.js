const COURSE_CODE_REGEX = /^[A-Z0-9]{2,20}$/;
const REVIEW_STATUSES = ['approved', 'rejected'];
const QUEUE_STATUSES = ['pending', 'approved', 'rejected'];

// Query strings and multipart fields arrive as TEXT: "5" → 5, anything else → null.
function readPositiveInt(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function checkText(errors, value, field, min, max, required = true) {
  if (value === undefined || value === null || value === '') {
    if (required) errors.push({ field, message: `${field} is required.` });
    return;
  }
  if (typeof value !== 'string' || value.trim().length < min || value.length > max) {
    errors.push({ field, message: `${field} must be ${min}-${max} characters.` });
  }
}

function validateUniversity(req) {
  const errors = [];
  checkText(errors, req.body.name, 'name', 2, 150);
  return errors;
}

function validateCourse(req) {
  const errors = [];
  const { university_id: universityId, course_code: courseCode, title } = req.body;

  if (!Number.isInteger(universityId) || universityId <= 0) {
    errors.push({ field: 'university_id', message: 'university_id must be a positive integer.' });
  }
  if (typeof courseCode !== 'string' || !COURSE_CODE_REGEX.test(courseCode.toUpperCase().replace(/\s+/g, ''))) {
    errors.push({ field: 'course_code', message: 'course_code must be 2-20 letters/digits, e.g. "CSIS228".' });
  }
  checkText(errors, title, 'title', 2, 150);
  return errors;
}

function validateCourseQuery(req) {
  if (req.query.university_id !== undefined && readPositiveInt(req.query.university_id) === null) {
    return [{ field: 'university_id', message: 'university_id must be a positive integer.' }];
  }
  return [];
}

function validateMaterialQuery(req) {
  if (readPositiveInt(req.query.course_id) === null) {
    return [{ field: 'course_id', message: 'course_id is required and must be a positive integer.' }];
  }
  return [];
}

// Runs AFTER multer, so req.body holds the text fields and req.file the uploaded file.
function validateMaterialUpload(req) {
  const errors = [];
  if (readPositiveInt(req.body.course_id) === null) {
    errors.push({ field: 'course_id', message: 'course_id must be a positive integer.' });
  }
  checkText(errors, req.body.title, 'title', 3, 150);
  checkText(errors, req.body.description, 'description', 0, 2000, false);
  if (!req.file) {
    errors.push({ field: 'file', message: 'Attach the material in a form field named "file".' });
  }
  return errors;
}

function validateReviewQueueQuery(req) {
  if (req.query.status !== undefined && !QUEUE_STATUSES.includes(req.query.status)) {
    return [{ field: 'status', message: `status must be one of: ${QUEUE_STATUSES.join(', ')}.` }];
  }
  return [];
}

function validateMaterialReview(req) {
  const errors = [];
  const { status, note } = req.body;

  if (!REVIEW_STATUSES.includes(status)) {
    errors.push({ field: 'status', message: 'status must be "approved" or "rejected".' });
  }
  checkText(errors, note, 'note', 1, 500, status === 'rejected');
  return errors;
}

module.exports = {
  readPositiveInt,
  validateUniversity,
  validateCourse,
  validateCourseQuery,
  validateMaterialQuery,
  validateMaterialUpload,
  validateReviewQueueQuery,
  validateMaterialReview,
};