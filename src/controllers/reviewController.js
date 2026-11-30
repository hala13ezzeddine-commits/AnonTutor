const reviewService = require('../services/reviewService');

// POST /api/assignments/:id/reviews  { rating, comment }
async function create(req, res) {
  const review = await reviewService.submitReview(req.user, Number(req.params.id), {
    rating: req.body.rating,
    comment: req.body.comment,
  });
  res.status(201).json({ data: review });
}

module.exports = { create };
