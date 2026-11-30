const assignmentService = require('./assignmentService');
const moderationService = require('./moderationService');
const reviewRepository = require('../repositories/reviewRepository');
const AppError = require('../utils/AppError');

/**
 * The student or the tutor of a COMPLETED job reviews the other person (once).
 * @param {object} user - the logged-in user (req.user)
 * @param {number} assignmentId
 * @param {{ rating: number, comment?: string }} input - rating 1-5, optional comment
 * @returns {Promise<object>} the saved review
 * @throws {AppError} 404 not your job, 409 not completed yet / already reviewed, 400 comment blocked by moderation
 */
async function submitReview(user, assignmentId, { rating, comment }) {
  const assignment = await assignmentService.loadAssignment(user, assignmentId);
  if (!assignmentService.roleInAssignment(user, assignment)) {
    throw AppError.forbidden('Only the student and tutor of this job can review it.');
  }
  if (assignment.status !== 'completed') {
    throw AppError.conflict('You can leave a review once the job is completed.');
  }

  const cleanComment = typeof comment === 'string' && comment.trim() !== '' ? comment.trim() : null;
  if (cleanComment) await moderationService.assertAllowed(cleanComment, { where: 'your review' });

  try {
    return await reviewRepository.create({ assignmentId, reviewerId: user.user_id, rating, comment: cleanComment });
  } catch (err) {
    if (err.code === '23505') throw AppError.conflict('You already reviewed this job.');
    throw err;
  }
}

/**
 * The reviews of one job, split into the user's own review and the other person's.
 * @param {object} user
 * @param {number} assignmentId
 * @returns {Promise<{ mine: object|null, theirs: object|null }>}
 */
async function getAssignmentReviews(user, assignmentId) {
  const assignment = await assignmentService.loadAssignment(user, assignmentId);
  const myRole = assignmentService.roleInAssignment(user, assignment);
  const reviews = await reviewRepository.findForAssignment(assignmentId);
  return {
    mine: reviews.find((r) => r.reviewer_role === myRole) || null,
    theirs: reviews.find((r) => r.reviewer_role !== myRole) || null,
  };
}

/**
 * A tutor's average rating and their latest reviews (for the tutor's home page).
 * @param {number|string} tutorId
 * @param {number} [limit=5]
 * @returns {Promise<{ average: number|null, count: number, recent: object[] }>}
 */
async function getTutorRating(tutorId, limit = 5) {
  const [summary, recent] = await Promise.all([
    reviewRepository.summaryForTutor(tutorId),
    reviewRepository.recentForTutor(tutorId, limit),
  ]);
  return { ...summary, recent };
}

module.exports = { submitReview, getAssignmentReviews, getTutorRating };
