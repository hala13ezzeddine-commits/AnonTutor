function validateCreateSubject(req) {
  const errors = [];
  const { name } = req.body;

  if (typeof name !== 'string' || name.trim() === '') {
    errors.push({ field: 'name', message: 'Subject name is required.' });
  } else if (name.trim().length > 100) {
    errors.push({ field: 'name', message: 'Subject name must be at most 100 characters.' });
  }

  return errors;
}

module.exports = { validateCreateSubject };