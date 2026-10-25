const { pool } = require('../config/db');

// Log a user out everywhere: delete all their sessions from the session store.
async function deleteForUser(userId, client = pool) {
  await client.query(`DELETE FROM "session" WHERE sess->>'userId' = $1`, [String(userId)]);
}

module.exports = { deleteForUser };