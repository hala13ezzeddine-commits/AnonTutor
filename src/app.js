const express = require('express');
const path = require('path');
const db = require('./config/db');
const asyncHandler = require('./utils/asyncHandler');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const subjectRoutes = require('./routes/subjectRoutes');
const authRoutes = require('./routes/authRoutes');
const { sessionMiddleware } = require('./config/session');
const tutorRoutes = require('./routes/tutorRoutes');
const requestRoutes = require('./routes/requestRoutes');
const assignmentRoutes = require('./routes/assignmentRoutes');
const libraryRoutes = require('./routes/libraryRoutes');
const adminRoutes = require('./routes/adminRoutes');
const pageRoutes = require('./routes/pageRoutes');
const viewHelpers = require('./utils/viewHelpers');

const app = express();

// View engine (EJS)
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));
Object.assign(app.locals, viewHelpers);
// Body parsers

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Sessions (must come before any route that uses req.session)
app.use(sessionMiddleware);
app.use('/api/auth', authRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/tutors', tutorRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/tutors', tutorRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', libraryRoutes);

// Static files
app.use(express.static(path.join(__dirname, '..', 'public')));

// Health check
app.get('/api/health', asyncHandler(async (req, res) => {
  const result = await db.query('SELECT NOW() AS time');
  res.json({ data: { status: 'ok', dbTime: result.rows[0].time } });
}));
// API routes
app.use('/api/auth', authRoutes);
app.use('/api/subjects', subjectRoutes);

// API routes
app.use('/api/subjects', subjectRoutes);




// Unknown API URLs → JSON 404 right here (they never reach the pages)
app.use('/api', notFound);

// Pages (EJS)
app.use(pageRoutes);

// These two MUST come last, in this order
app.use(notFound);
app.use(errorHandler);

module.exports = app;