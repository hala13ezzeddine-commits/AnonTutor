const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PSEUDONYM_REGEX = /^[A-Za-z0-9_]{3,30}$/;
const SIGNUP_ROLES = ['student', 'tutor']; // admin can NEVER be chosen at sign-up

function validateRegister(req) {
  const errors = [];
  const { email, password, role, anonymous_name: anonymousName } = req.body;

  // Email
  if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    errors.push({ field: 'email', message: 'A valid email is required.' });
  } else if (email.trim().length > 255) {
    errors.push({ field: 'email', message: 'Email must be at most 255 characters.' });
  }

  // Password
  if (typeof password !== 'string' || password.length < 8) {
    errors.push({ field: 'password', message: 'Password must be at least 8 characters.' });
  } else if (Buffer.byteLength(password, 'utf8') > 72) {
    errors.push({ field: 'password', message: 'Password is too long.' });
  } else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    errors.push({ field: 'password', message: 'Password must contain at least one letter and one number.' });
  }

  // Role
  if (!SIGNUP_ROLES.includes(role)) {
    errors.push({ field: 'role', message: 'Role must be student or tutor.' });
  }

  // Pseudonym
  if (typeof anonymousName !== 'string' || !PSEUDONYM_REGEX.test(anonymousName)) {
    errors.push({
      field: 'anonymous_name',
      message: 'Pseudonym must be 3-30 characters: letters, numbers, or underscores.',
    });
  }

  return errors;
}
function validateLogin(req) {
  const errors = [];
  const { email, password } = req.body;

  if (typeof email !== 'string' || email.trim() === '') {
    errors.push({ field: 'email', message: 'Email is required.' });
  }
  if (typeof password !== 'string' || password === '') {
    errors.push({ field: 'password', message: 'Password is required.' });
  }

  return errors;
}
module.exports = { validateRegister, validateLogin };