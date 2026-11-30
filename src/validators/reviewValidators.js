/**
 * Body: { rating: 1-5 (whole number), comment?: text up to 2000 characters }
 * @param {{ body: object }} req
 * @returns {{ field: string, message: string }[]} empty when valid
 */
function validateReview(req) {
  const errors = [];
  const { rating, comment } = req.body;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    errors.push({ field: 'rating', message: 'Choose a rating from 1 to 5 stars.' });
  }
  if (comment !== undefined && comment !== null && (typeof comment !== 'string' || comment.length > 2000)) {
    errors.push({ field: 'comment', message: 'The comment can be at most 2000 characters.' });
  }
  return errors;
}

module.exports = { validateReview };
