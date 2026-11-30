const authService = require('../services/authService');
const { regenerateSession, destroySession } = require('../utils/sessionHelpers');
const { SESSION_COOKIE_NAME } = require('../config/session');
const { recordLoginFailure, clearLoginFailures } = require('../middleware/loginLimiter');

async function register(req, res) {
  const user = await authService.registerUser({
    email: req.body.email,
    password: req.body.password,
    role: req.body.role,
    anonymousName: req.body.anonymous_name,
  });
  res.status(201).json({ data: user });
}

async function login(req, res) {
  let user;
  try {
    user = await authService.loginUser({ email: req.body.email, password: req.body.password });
  } catch (err) {
    if (err.statusCode === 401) recordLoginFailure(req); // wrong email or password
    throw err;
  }
  clearLoginFailures(req);

  await regenerateSession(req);    // new session ID → prevents session fixation
  req.session.userId = user.user_id;

  res.json({ data: user });
}

async function logout(req, res) {
  await destroySession(req);
  res.clearCookie(SESSION_COOKIE_NAME);
  res.json({ data: { message: 'Logged out.' } });
}

async function me(req, res) {
  res.json({ data: req.user });
}

module.exports = { register, login, logout, me };