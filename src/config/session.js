const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const { pool } = require('./db');

if (!process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET is missing from .env');
}

const SESSION_COOKIE_NAME = 'anontutor.sid';

const sessionMiddleware = session({
  store: new PgSession({ pool, tableName: 'session' }),
  name: SESSION_COOKIE_NAME,
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 2, // 2 hours
  },
});

module.exports = { sessionMiddleware, SESSION_COOKIE_NAME };