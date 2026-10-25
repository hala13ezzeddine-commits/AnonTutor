// Creates an admin account. Run only by the developer:
//   npm run create-admin -- <email> <password> <pseudonym>
require('dotenv').config();
const bcrypt = require('bcrypt');
const { pool } = require('../src/config/db');
const userRepository = require('../src/repositories/userRepository');

async function main() {
  const [email, password, anonymousName] = process.argv.slice(2);

  if (!email || !password || !anonymousName) {
    console.error('Usage: npm run create-admin -- <email> <password> <pseudonym>');
    process.exit(1);
  }
  if (password.length < 12) {
    console.error('Admin password must be at least 12 characters.');
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const admin = await userRepository.create({
    email: email.trim().toLowerCase(),
    passwordHash,
    role: 'admin',
    anonymousName,
  });

  console.log('Admin created:', admin);
  await pool.end();
}

main().catch(async (err) => {
  console.error('Failed to create admin:', err.message);
  await pool.end();
  process.exit(1);
});