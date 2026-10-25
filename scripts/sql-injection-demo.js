require('dotenv').config();
const { pool, query } = require('../src/config/db');

async function main() {
  // Pretend an attacker typed this into the "email" box of a login form:
  const evilInput = "nobody@test.com' OR '1'='1";

  // ❌ UNSAFE: user input glued directly into the SQL string
  const unsafeSql = `SELECT user_id, email, role FROM users WHERE email = '${evilInput}'`;
  console.log('\nUNSAFE SQL sent to the database:\n ', unsafeSql);
  const unsafe = await query(unsafeSql);
  console.log('UNSAFE result (should be nothing, but...):', unsafe.rows);

  // ✅ SAFE: placeholder $1, value sent separately
  const safe = await query('SELECT user_id, email, role FROM users WHERE email = $1', [evilInput]);
  console.log('\nSAFE result:', safe.rows);

  await pool.end(); // close the pool so the script can exit
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});