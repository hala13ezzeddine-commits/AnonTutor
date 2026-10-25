require('dotenv').config();
const http = require('http');
const app = require('./src/app');
const { pool } = require('./src/config/db');

const PORT = process.env.PORT || 3000;
const server = http.createServer(app);

async function start() {
  try {
    await pool.query('SELECT 1');
    console.log('Connected to PostgreSQL');
  } catch (err) {
    console.error('Could not connect to PostgreSQL:', err.message);
    process.exit(1);
  }

  server.listen(PORT, () => {
    console.log(`AnonTutor running on http://localhost:${PORT}`);
  });
}

start();