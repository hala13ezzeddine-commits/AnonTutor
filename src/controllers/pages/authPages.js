const authService = require('../../services/authService');
const { validateLogin, validateRegister } = require('../../validators/authValidators');
const { regenerateSession, destroySession } = require('../../utils/sessionHelpers');
const { SESSION_COOKIE_NAME } = require('../../config/session');
const { toFieldErrors, isUserError } = require('../../utils/formUtils');
const { assertLoginAllowed, recordLoginFailure, clearLoginFailures } = require('../../middleware/loginLimiter');

function home(req, res) {
  if (res.locals.currentUser) return res.redirect('/dashboard');
  res.render('home', { title: 'Welcome' });
}

function showLogin(req, res) {
  if (res.locals.currentUser) return res.redirect('/dashboard');
  res.render('auth/login', { title: 'Log in' });
}

async function login(req, res) {
  const values = { email: req.body.email };

  // 1) Same validator as the API
  const errors = validateLogin(req);
  if (errors.length > 0) {
    return res.status(400).render('auth/login', { title: 'Log in', errors: toFieldErrors(errors), values });
  }

  // 2) Same service as the API
  try {
    assertLoginAllowed(req); // 429 after too many failed attempts
    let user;
    try {
      user = await authService.loginUser({ email: req.body.email, password: req.body.password });
    } catch (err) {
      if (err.statusCode === 401) recordLoginFailure(req);
      throw err;
    }
    clearLoginFailures(req);
    await regenerateSession(req);
    req.session.userId = user.user_id;
    req.flash('success', `Welcome back, ${user.anonymous_name}!`);
    return res.redirect('/dashboard');
  } catch (err) {
    if (isUserError(err)) {
      return res.status(err.statusCode).render('auth/login', { title: 'Log in', errors: { form: err.message }, values });
    }
    throw err;
  }
}

function showRegister(req, res) {
  if (res.locals.currentUser) return res.redirect('/dashboard');
  res.render('auth/register', { title: 'Register' });
}

async function register(req, res) {
  const values = {
    email: req.body.email,
    anonymous_name: req.body.anonymous_name,
    role: req.body.role,
  };

  const errors = validateRegister(req);
  if (errors.length > 0) {
    return res.status(400).render('auth/register', { title: 'Register', errors: toFieldErrors(errors), values });
  }

  try {
    await authService.registerUser({
      email: req.body.email,
      password: req.body.password,
      role: req.body.role,
      anonymousName: req.body.anonymous_name,
    });
    req.flash('success', 'Account created! You can log in now.');
    return res.redirect('/login');
  } catch (err) {
    if (isUserError(err)) {
      return res.status(err.statusCode).render('auth/register', { title: 'Register', errors: { form: err.message }, values });
    }
    throw err;
  }
}

async function logout(req, res) {
  await destroySession(req);
  res.clearCookie(SESSION_COOKIE_NAME);
  res.redirect('/');
}

module.exports = { home, showLogin, login, showRegister, register, logout };