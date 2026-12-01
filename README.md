# AnonTutor

An anonymous peer-tutoring platform. Students post help requests, get matched with tutors, and work together through real-time chat and live sessions, without revealing who they are.

Payments run in demo mode: no real money is charged or transferred.

## Features

- Accounts with bcrypt passwords, PostgreSQL-backed sessions, role-based access (student / tutor / admin), login rate limit (5 failures in 15 minutes)
- Help requests: async with a deadline, or a live session booked for a time slot; PDF/PNG/JPEG attachments; cancellation and automatic expiry
- Tutor matching: 0.5 x skill + 0.3 x availability + 0.2 x price; live requests only match tutors free for that slot, with no double booking
- Demo payments: the chat opens after the student pays; completing a job creates the tutor's payout (minus a 10% fee); admins record transfers
- Real-time chat (Socket.IO): header chat panel, unread badge, typing, presence, photo/PDF sharing, live session start/end
- Privacy and moderation: contact details are blocked, the OpenAI Moderation API blocks harmful content, photo metadata (GPS) is removed from uploads
- Reviews (1-5 stars) and reports (messages, materials, people) handled by admins
- Study library with admin review; admin dashboard, user management, payouts and an append-only audit log
- Responsive EJS + Bootstrap 5 front end (served locally) with client-side validation

## Tech stack

Node.js, Express 5, EJS, PostgreSQL, Socket.IO, express-session + connect-pg-simple, Multer, bcrypt, Bootstrap 5, OpenAI Moderation API, node:test

## Getting started

```bash
npm install
copy .env.example .env        # macOS/Linux: cp .env.example .env
```

Fill in `DATABASE_URL` and `SESSION_SECRET` in `.env`. `OPENAI_API_KEY` is optional.

```bash
psql -U postgres -c "CREATE DATABASE anontutor;"
psql -U postgres -d anontutor -f db/schema.sql
npm run create-admin -- admin@example.com "YourAdminPass2026!" AdminOne    # password: 12+ characters
npm run dev
```

The app runs at http://localhost:3000 by default.

Optional demo tutors: `psql -U postgres -d anontutor -f db/seed-matching.sql`

### Existing database

Run `db/migrations/001` to `004` in order, each with `psql -U postgres -d anontutor -f <file>`. Each migration is safe to run twice.

## Testing

`npm test` runs 27 unit tests (contact rules, moderation, matching, metadata stripping, payments/reviews/reports rules). No database is needed.

## Project structure

```
src/
  config/        database and session setup
  controllers/   request handlers
  services/      business logic
  repositories/  SQL queries
  routes/        API and page routes
  sockets/       real-time events
  middleware/    auth guards and error handling
views/           EJS templates
db/              schema, seed data and migrations
```

Full technical documentation (API endpoints, database schema, methods reference) is provided separately.
