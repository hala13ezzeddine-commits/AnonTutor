-- ---------- RESET (development only) ----------
-- Children first, then parents (a parent can't be dropped while a FK points to it).
DROP TABLE IF EXISTS messages;
DROP TABLE IF EXISTS live_sessions;
DROP TABLE IF EXISTS request_assignments;
DROP TABLE IF EXISTS request_files;
DROP TABLE IF EXISTS help_requests;
DROP TABLE IF EXISTS tutor_subjects;
DROP TABLE IF EXISTS subjects;
DROP TABLE IF EXISTS tutor_profiles;
DROP TABLE IF EXISTS users;

-- ---------- USERS ----------
CREATE TABLE users (
  user_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email          VARCHAR(255) NOT NULL UNIQUE,
  password_hash  VARCHAR(255) NOT NULL,
  role           VARCHAR(10)  NOT NULL CHECK (role IN ('student', 'tutor', 'admin')),
  anonymous_name VARCHAR(50)  NOT NULL UNIQUE,
  is_active      BOOLEAN      NOT NULL DEFAULT true,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ---------- TUTOR PROFILES (1:1 with a tutor user) ----------
CREATE TABLE tutor_profiles (
  user_id               BIGINT PRIMARY KEY
                        REFERENCES users(user_id) ON DELETE RESTRICT,
  bio                   TEXT,
  qualification_summary TEXT,
  hourly_rate           NUMERIC(10,2) NOT NULL CHECK (hourly_rate > 0),
  availability          JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- ---------- SUBJECTS ----------
CREATE TABLE subjects (
  subject_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       VARCHAR(100) NOT NULL UNIQUE
);

-- ---------- TUTOR <-> SUBJECT (many-to-many) ----------
CREATE TABLE tutor_subjects (
  tutor_id    BIGINT   NOT NULL REFERENCES tutor_profiles(user_id) ON DELETE CASCADE,
  subject_id  BIGINT   NOT NULL REFERENCES subjects(subject_id)    ON DELETE RESTRICT,
  skill_level SMALLINT NOT NULL CHECK (skill_level BETWEEN 1 AND 5),
  PRIMARY KEY (tutor_id, subject_id)
);
-- ---------- HELP REQUESTS ----------
CREATE TABLE help_requests (
  request_id  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id  BIGINT        NOT NULL REFERENCES users(user_id)       ON DELETE RESTRICT,
  subject_id  BIGINT        NOT NULL REFERENCES subjects(subject_id) ON DELETE RESTRICT,
  description TEXT          NOT NULL CHECK (length(btrim(description)) > 0),
  deadline    TIMESTAMPTZ   NOT NULL,
  budget      NUMERIC(10,2) NOT NULL CHECK (budget > 0),
  help_mode   VARCHAR(10)   NOT NULL CHECK (help_mode IN ('async', 'live')),
  status      VARCHAR(20)   NOT NULL DEFAULT 'open'
              CHECK (status IN ('open', 'assigned', 'in_progress', 'completed', 'cancelled', 'expired')),
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
-- ---------- REQUEST FILES (metadata only; the file itself lives in /uploads) ----------
CREATE TABLE request_files (
  file_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id  BIGINT       NOT NULL REFERENCES help_requests(request_id) ON DELETE CASCADE,
  file_name   VARCHAR(255) NOT NULL,
  storage_key VARCHAR(255) NOT NULL UNIQUE,
  mime_type   VARCHAR(100) NOT NULL,
  size_bytes  INTEGER      NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  uploaded_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
-- ---------- REQUEST ASSIGNMENTS (student offers a request to a tutor) ----------
CREATE TABLE request_assignments (
  assignment_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id    BIGINT      NOT NULL REFERENCES help_requests(request_id) ON DELETE RESTRICT,
  tutor_id      BIGINT      NOT NULL REFERENCES tutor_profiles(user_id)   ON DELETE RESTRICT,
  status        VARCHAR(20) NOT NULL DEFAULT 'offered'
                CHECK (status IN ('offered', 'accepted', 'completed', 'declined', 'cancelled')),
  assigned_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at  TIMESTAMPTZ
);

-- Only ONE active (offered/accepted/completed) assignment per request.
-- Declined/cancelled rows are ignored, so the student can offer to another tutor.
CREATE UNIQUE INDEX uq_assignments_one_active_per_request
  ON request_assignments (request_id)
  WHERE status IN ('offered', 'accepted', 'completed');
  -- ---------- LIVE SESSIONS ----------
CREATE TABLE live_sessions (
  session_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  assignment_id BIGINT      NOT NULL REFERENCES request_assignments(assignment_id) ON DELETE RESTRICT,
  started_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at      TIMESTAMPTZ,
  status        VARCHAR(10) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
  CHECK (ended_at IS NULL OR ended_at >= started_at)
);

-- Only one session can be running per assignment at a time.
CREATE UNIQUE INDEX uq_live_sessions_one_active
  ON live_sessions (assignment_id)
  WHERE status = 'active';
  -- ---------- MESSAGES (chat inside an assignment) ----------
CREATE TABLE messages (
  message_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  assignment_id BIGINT      NOT NULL REFERENCES request_assignments(assignment_id) ON DELETE RESTRICT,
  sender_id     BIGINT      NOT NULL REFERENCES users(user_id)                     ON DELETE RESTRICT,
  body          TEXT        NOT NULL
                CHECK (length(btrim(body)) > 0 AND char_length(body) <= 4000),
  is_hidden     BOOLEAN     NOT NULL DEFAULT false,
  sent_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at       TIMESTAMPTZ
);
-- ---------- INDEXES ----------
-- PostgreSQL does NOT index foreign keys automatically, so we add the ones we search by.
CREATE INDEX idx_help_requests_student       ON help_requests (student_id);
CREATE INDEX idx_help_requests_status_deadline ON help_requests (status, deadline);
CREATE INDEX idx_request_files_request       ON request_files (request_id);
CREATE INDEX idx_assignments_tutor           ON request_assignments (tutor_id);
CREATE INDEX idx_live_sessions_assignment    ON live_sessions (assignment_id);
CREATE INDEX idx_messages_assignment_sent    ON messages (assignment_id, sent_at);
CREATE INDEX idx_tutor_subjects_subject      ON tutor_subjects (subject_id);