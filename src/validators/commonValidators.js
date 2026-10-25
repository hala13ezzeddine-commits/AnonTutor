// Rules shared by many routes.

function validateIdParam(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return [{ field: 'id', message: 'ID must be a positive integer.' }];
  }
  return [];
}

module.exports = { validateIdParam };