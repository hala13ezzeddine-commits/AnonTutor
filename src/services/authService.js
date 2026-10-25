const bcrypt = require('bcrypt');
const userRepository = require('../repositories/userRepository');
const AppError = require('../utils/AppError');

const BCRYPT_ROUNDS = 12;
// Used when the email doesn't exist, so a failed login takes the same time either way.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', BCRYPT_ROUNDS);

async function registerUser({ email, password, role, anonymousName }) {
  // Defense in depth: even if a future caller skips the validator, admins can't self-register.
  if (role !== 'student' && role !== 'tutor') {
    throw AppError.forbidden('You cannot register with this role.');
  }

  const normalizedEmail = email.trim().toLowerCase();

  if (await userRepository.findByEmailForAuth(normalizedEmail)) {
    throw AppError.conflict('An account with this email already exists.');
  }
  if (await userRepository.findByAnonymousName(anonymousName)) {
    throw AppError.conflict('This pseudonym is already taken.');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  return userRepository.create({ email: normalizedEmail, passwordHash, role, anonymousName });
}
async function loginUser({ email, password }) {
  const user = await userRepository.findByEmailForAuth(email.trim().toLowerCase());

  // Always run bcrypt, even if the user doesn't exist (same response time).
  const passwordMatches = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);

  if (!user || !passwordMatches) {
    throw AppError.unauthorized('Invalid email or password.');
  }
  if (!user.is_active) {
    throw AppError.forbidden('This account has been deactivated.');
  }

  return { user_id: user.user_id, role: user.role, anonymous_name: user.anonymous_name };
}

async function getCurrentUser(userId) {
  const user = await userRepository.findById(userId);
  if (!user || !user.is_active) {
    throw AppError.unauthorized();
  }
  return {
    user_id: user.user_id,
    email: user.email,
    role: user.role,
    anonymous_name: user.anonymous_name,
    created_at: user.created_at,
  };
}

module.exports = { registerUser, loginUser, getCurrentUser };