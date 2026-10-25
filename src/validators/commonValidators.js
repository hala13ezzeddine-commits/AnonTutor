const MONEY_REGEX = /^\d+(\.\d{1,2})?$/;

// Returns a validator that checks req.params[paramName] is a positive integer.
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

// A positive amount, at most `max`, with at most 2 decimal places.
function isValidMoney(value, max) {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= max &&
    MONEY_REGEX.test(String(value))
  );
}

module.exports = { validatePositiveIntParam, validateIdParam, isValidMoney };