/// Returns a validator that checks req.params[paramName] is a positive integer.
function validatePositiveIntParam(paramName) {
  return (req) => {
    const value = Number(req.params[paramName]);
    if (!Number.isInteger(value) || value <= 0) {
      return [{ field: paramName, message: `${paramName} must be a positive integer.` }];
    }
    return [];
  };
}

const validateIdParam = validatePositiveIntParam('id');

module.exports = { validatePositiveIntParam, validateIdParam };