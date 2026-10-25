const express = require('express');
const path = require('path');
const db = require('./config/db');

const app = express();

// 1) View engine: when we call res.render('home'), Express looks for views/home.ejs
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));

// 2) Body parsers: turn the raw request body into a JS object at req.body
app.use(express.json());                          // for JSON (API calls)
app.use(express.urlencoded({ extended: false })); // for HTML <form> submissions

// 3) Static files: anything in /public is served directly (e.g. /css/style.css)
app.use(express.static(path.join(__dirname, '..', 'public')));

// 4) A test route
// Health check: confirms the server AND the database are working
app.get('/api/health', async (req, res) => {
  try {
    const result = await db.query('SELECT NOW() AS time');
    res.json({ data: { status: 'ok', dbTime: result.rows[0].time } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: { code: 'DB_ERROR', message: 'Database unavailable.' } });
  }
});

module.exports = app;