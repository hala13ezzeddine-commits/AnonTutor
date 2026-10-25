require('dotenv').config();
const { initSockets } = require('./src/sockets');
const http = require('http');
const app = require('./src/app');
const { pool } = require('./src/config/db');
const requestService = require('./src/services/requestService');
const PORT = process.env.PORT || 3000;
const server = http.createServer(app);
const io = initSockets(server);
app.set('io', io); // lets controllers broadcast (req.app.get('io'))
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

  // Every minute: mark open requests whose deadline passed as "expired".
  const expireJob = async () => {
    try {
      const count = await requestService.expireOverdueRequests();
      if (count > 0) console.log(`Expired ${count} overdue request(s).`);
    } catch (err) {
      console.error('Expire job failed:', err.message);
    }
  };
  expireJob();
  setInterval(expireJob, 60 * 1000);
}

start();