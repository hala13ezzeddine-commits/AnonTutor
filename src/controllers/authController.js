const authService = require('../services/authService');
const { regenerateSession, destroySession } = require('../utils/sessionHelpers');
const { SESSION_COOKIE_NAME } = require('../config/session');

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
  const user = await authService.loginUser({
    email: req.body.email,
    password: req.body.password,
  });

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