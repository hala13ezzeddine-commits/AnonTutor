-- ---------- RESET (development only) ----------
-- Children first, then parents (a parent can't be dropped while a FK points to it).
DROP TABLE IF EXISTS "session";
DROP TABLE IF EXISTS audit_log;
DROP TABLE IF EXISTS reports;
DROP TABLE IF EXISTS reviews;
DROP TABLE IF EXISTS study_materials;
DROP TABLE IF EXISTS courses;
DROP TABLE IF EXISTS universities;
DROP TABLE IF EXISTS tutor_payouts;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS message_files;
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
  live_start  TIMESTAMPTZ,  -- live requests: the scheduled session (migration 002)
  live_end    TIMESTAMPTZ,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_live_schedule CHECK (
    (help_mode = 'live') = (live_start IS NOT NULL AND live_end IS NOT NULL)
    AND (live_end IS NULL OR live_end > live_start)
  )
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
  -- May be empty only for a file message (its caption is optional); messageService checks "text or file".
  body          TEXT        NOT NULL DEFAULT ''
                CONSTRAINT messages_body_check CHECK (char_length(body) <= 4000),
  is_hidden     BOOLEAN     NOT NULL DEFAULT false,
  sent_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at       TIMESTAMPTZ
);

-- ---------- MESSAGE FILES (a photo or PDF shared in the chat; one file per message) ----------
CREATE TABLE message_files (
  message_id  BIGINT       PRIMARY KEY REFERENCES messages(message_id) ON DELETE CASCADE,
  file_name   VARCHAR(255) NOT NULL CHECK (length(btrim(file_name)) > 0),
  storage_key VARCHAR(255) NOT NULL UNIQUE,
  mime_type   VARCHAR(50)  NOT NULL CHECK (mime_type IN ('application/pdf', 'image/png', 'image/jpeg')),
  size_bytes  INT          NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  uploaded_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
-- ---------- PAYMENTS (student pays for a request; sandbox provider) ----------
CREATE TABLE payments (
  payment_id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id   BIGINT        NOT NULL REFERENCES help_requests(request_id) ON DELETE RESTRICT,
  amount       NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  platform_fee NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (platform_fee >= 0),
  status       VARCHAR(10)   NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'paid', 'refunded', 'failed')),
  provider_ref VARCHAR(100)  NOT NULL UNIQUE,
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  paid_at      TIMESTAMPTZ,
  CHECK (platform_fee <= amount),
  CHECK (status <> 'paid' OR paid_at IS NOT NULL)
);

-- A request can't be paid twice: only one pending/paid payment per request.
CREATE UNIQUE INDEX uq_payments_one_active_per_request
  ON payments (request_id)
  WHERE status IN ('pending', 'paid');
  -- ---------- TUTOR PAYOUTS (admin transfers money manually) ----------
CREATE TABLE tutor_payouts (
  payout_id  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  payment_id BIGINT        NOT NULL UNIQUE REFERENCES payments(payment_id) ON DELETE RESTRICT,
  tutor_id   BIGINT        NOT NULL REFERENCES tutor_profiles(user_id)    ON DELETE RESTRICT,
  amount     NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  status     VARCHAR(10)   NOT NULL DEFAULT 'pending'
             CHECK (status IN ('pending', 'paid', 'failed')),
  reference  VARCHAR(100),
  created_at TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  paid_at    TIMESTAMPTZ,
  CHECK (status <> 'paid' OR (paid_at IS NOT NULL AND reference IS NOT NULL))
);
-- ---------- REVIEWS ----------
CREATE TABLE reviews (
  review_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  assignment_id BIGINT      NOT NULL REFERENCES request_assignments(assignment_id) ON DELETE RESTRICT,
  reviewer_id   BIGINT      NOT NULL REFERENCES users(user_id)                     ON DELETE RESTRICT,
  rating        SMALLINT    NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment       TEXT        CHECK (comment IS NULL OR char_length(comment) <= 2000),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (assignment_id, reviewer_id)
);
-- ---------- REPORTS (users flag a message, material, or user) ----------
CREATE TABLE reports (
  report_id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reporter_id BIGINT      NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  target_type VARCHAR(10) NOT NULL CHECK (target_type IN ('message', 'material', 'user')),
  target_id   BIGINT      NOT NULL,
  reason_code VARCHAR(30) NOT NULL
              CHECK (reason_code IN ('spam', 'harassment', 'inappropriate', 'academic_dishonesty', 'privacy', 'other')),
  details     TEXT        CHECK (details IS NULL OR char_length(details) <= 2000),
  status      VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  resolved_by BIGINT      REFERENCES users(user_id) ON DELETE RESTRICT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  CHECK (status = 'open' OR (resolved_by IS NOT NULL AND resolved_at IS NOT NULL))
);
-- ---------- AUDIT LOG (append-only record of admin actions) ----------
CREATE TABLE audit_log (
  log_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id    BIGINT      NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  action      VARCHAR(50) NOT NULL,
  entity_type VARCHAR(30) NOT NULL,
  entity_id   BIGINT      NOT NULL,
  details     JSONB       NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Block any UPDATE or DELETE on audit_log.
CREATE OR REPLACE FUNCTION prevent_audit_log_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_log_append_only
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_change();
  -- ---------- UNIVERSITIES & COURSES ----------
CREATE TABLE universities (
  university_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          VARCHAR(150) NOT NULL UNIQUE
);

CREATE TABLE courses (
  course_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  university_id BIGINT       NOT NULL REFERENCES universities(university_id) ON DELETE RESTRICT,
  course_code   VARCHAR(20)  NOT NULL,
  title         VARCHAR(150) NOT NULL,
  UNIQUE (university_id, course_code)
);
-- ---------- STUDY MATERIALS (public only after admin approval) ----------
CREATE TABLE study_materials (
  material_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  course_id   BIGINT       NOT NULL REFERENCES courses(course_id) ON DELETE RESTRICT,
  uploader_id BIGINT       NOT NULL REFERENCES users(user_id)     ON DELETE RESTRICT,
  reviewer_id BIGINT       REFERENCES users(user_id)              ON DELETE RESTRICT,
  title       VARCHAR(150) NOT NULL CHECK (length(btrim(title)) > 0),
  description TEXT,
  file_name   VARCHAR(255) NOT NULL,
  storage_key VARCHAR(255) NOT NULL UNIQUE,
  mime_type   VARCHAR(100) NOT NULL,
  size_bytes  INTEGER      NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  status      VARCHAR(10)  NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  review_note TEXT     CHECK (review_note IS NULL OR char_length(review_note) <= 500),
  CHECK (status = 'pending' OR (reviewer_id IS NOT NULL AND reviewed_at IS NOT NULL))
);
-- ---------- SESSIONS (used by connect-pg-simple / express-session) ----------
CREATE TABLE "session" (
  "sid"    VARCHAR      NOT NULL PRIMARY KEY,
  "sess"   JSON         NOT NULL,
  "expire" TIMESTAMP(6) NOT NULL
);
CREATE INDEX idx_session_expire ON "session" ("expire");
-- ---------- INDEXES ----------
-- PostgreSQL does NOT index foreign keys automatically, so we add the ones we search by.
CREATE INDEX idx_help_requests_student       ON help_requests (student_id);
CREATE INDEX idx_help_requests_status_deadline ON help_requests (status, deadline);
CREATE INDEX idx_help_requests_live_slot ON help_requests (live_start, live_end) WHERE help_mode = 'live';
CREATE INDEX idx_request_files_request       ON request_files (request_id);
CREATE INDEX idx_assignments_tutor           ON request_assignments (tutor_id);
CREATE INDEX idx_live_sessions_assignment    ON live_sessions (assignment_id);
CREATE INDEX idx_messages_assignment_sent    ON messages (assignment_id, sent_at);
CREATE INDEX idx_tutor_subjects_subject      ON tutor_subjects (subject_id);
CREATE INDEX idx_payments_request           ON payments (request_id);
CREATE INDEX idx_tutor_payouts_tutor        ON tutor_payouts (tutor_id);
CREATE INDEX idx_tutor_payouts_status       ON tutor_payouts (status);
CREATE INDEX idx_reviews_reviewer           ON reviews (reviewer_id);
CREATE INDEX idx_reports_status             ON reports (status);
CREATE INDEX idx_reports_target             ON reports (target_type, target_id);
CREATE INDEX idx_audit_log_entity           ON audit_log (entity_type, entity_id);
CREATE INDEX idx_audit_log_created          ON audit_log (created_at);
CREATE INDEX idx_study_materials_course_status ON study_materials (course_id, status);
CREATE INDEX idx_study_materials_uploader   ON study_materials (uploader_id);
