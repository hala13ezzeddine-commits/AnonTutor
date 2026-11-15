# AnonTutor

An anonymous peer-tutoring platform. Students post help requests, get matched with tutors, and work together through real-time chat and live sessions, without revealing who they are.

## Features

- Registration and login with bcrypt-hashed passwords and PostgreSQL-backed sessions
- Role-based access for students, tutors and admins
- Tutor profiles with subjects, skill levels and availability
- Help requests with file attachments, cancellation and expiry
- Tutor matching using a weighted scoring system
- Offers and acceptance handled with database transactions and a state machine
- Real-time chat, typing indicators, presence and live sessions (Socket.IO)
- Study library with admin review and audit logging
- Admin dashboard: stats, user management and message moderation

## Tech stack

Node.js, Express, PostgreSQL, EJS, Socket.IO, Multer

## Getting started

```bash
npm install
cp .env.example .env    # then fill in your own values
psql "$DATABASE_URL" -f db/schema.sql
npm run create-admin
npm run dev
```

The app runs at http://localhost:3000 by default.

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
