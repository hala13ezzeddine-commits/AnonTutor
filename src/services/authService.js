const bcrypt = require('bcrypt');
const userRepository = require('../repositories/userRepository');
const AppError = require('../utils/AppError');

const BCRYPT_ROUNDS = 12;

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

module.exports = { registerUser };