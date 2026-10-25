const matchingService = require('../services/matchingService');

async function getMatches(req, res) {
  const result = await matchingService.findMatchingTutors(req.user, Number(req.params.id));
  res.json({ data: result });
}

module.exports = { getMatches };