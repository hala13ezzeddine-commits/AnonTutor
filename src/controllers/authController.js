const authService = require('../services/authService');

async function register(req, res) {
  const user = await authService.registerUser({
    email: req.body.email,
    password: req.body.password,
    role: req.body.role,
    anonymousName: req.body.anonymous_name,
  });
  res.status(201).json({ data: user });
}

module.exports = { register };