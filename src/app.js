const express = require('express');
const path = require('path');
const db = require('./config/db');
const asyncHandler = require('./utils/asyncHandler');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const { sessionMiddleware } = require('./config/session');
const viewHelpers = require('./utils/viewHelpers');
const authRoutes = require('./routes/authRoutes');
const subjectRoutes = require('./routes/subjectRoutes');
const tutorRoutes = require('./routes/tutorRoutes');
const requestRoutes = require('./routes/requestRoutes');
const assignmentRoutes = require('./routes/assignmentRoutes');
const libraryRoutes = require('./routes/libraryRoutes');
const adminRoutes = require('./routes/adminRoutes');
const pageRoutes = require('./routes/pageRoutes');
const reportRoutes = require('./routes/reportRoutes');
const paymentRoutes = require('./routes/paymentRoutes');

const app = express();

// View engine (EJS) + helpers every template can use (formatDate, formatMoney, formatSize)
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));
Object.assign(app.locals, viewHelpers);

// Body parsers
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Express 5 leaves req.body undefined when there is no body: use {} so validators never crash
app.use((req, res, next) => {
  if (req.body === undefined) req.body = {};
  next();
});

// Sessions (must come before any route that uses req.session)
app.use(sessionMiddleware);

// Static files (CSS, browser JavaScript)
app.use(express.static(path.join(__dirname, '..', 'public')));
// Bootstrap and Bootstrap Icons, served from node_modules (works offline, no CDN needed)
app.use('/vendor/bootstrap', express.static(path.join(__dirname, '..', 'node_modules', 'bootstrap', 'dist')));
app.use('/vendor/bootstrap-icons', express.static(path.join(__dirname, '..', 'node_modules', 'bootstrap-icons', 'font')));

// Health check
app.get('/api/health', asyncHandler(async (req, res) => {
  const result = await db.query('SELECT NOW() AS time');
  res.json({ data: { status: 'ok', dbTime: result.rows[0].time } });
}));

// API routes (JSON)
app.use('/api/auth', authRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/tutors', tutorRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api', paymentRoutes); // demo payments + admin payouts (the provider webhook answers 501)
app.use('/api/admin', adminRoutes);
app.use('/api', libraryRoutes);

// Unknown API URLs → JSON 404 right here (they never reach the pages)
app.use('/api', notFound);

// Pages (EJS)
app.use(pageRoutes);

// These two MUST come last, in this order
app.use(notFound);
app.use(errorHandler);

module.exports = app;
