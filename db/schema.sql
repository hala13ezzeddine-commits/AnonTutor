
-- ---------- RESET (development only) ----------
-- Drops tables so we can re-run this file after changes.
-- Order matters: children first, then parents.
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