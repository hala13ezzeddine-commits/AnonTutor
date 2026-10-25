const { Pool } = require('pg');

// One pool for the whole app. It opens connections as needed and reuses them.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// If an idle connection breaks (e.g. PostgreSQL restarts), log it instead of crashing silently.
pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL error:', err.message);
});

// Helper used by every repository: always pass values separately as params ($1, $2...).
function query(text, params) {
  return pool.query(text, params);
}

// Runs `work(client)` inside BEGIN/COMMIT on ONE connection. Any error → ROLLBACK.
async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, withTransaction };