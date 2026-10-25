-- Sample tutors for testing the matching formula.
-- Safe to run more than once (ON CONFLICT DO NOTHING).
-- They have fake password hashes, so nobody can log in as them.

INSERT INTO users (email, password_hash, role, anonymous_name) VALUES
  ('alwayson@test.com', 'x', 'tutor', 'AlwaysOn'),
  ('expert@test.com',   'x', 'tutor', 'ExpertEagle'),
  ('rareslot@test.com', 'x', 'tutor', 'RareSlot')
ON CONFLICT (email) DO NOTHING;

INSERT INTO tutor_profiles (user_id, bio, hourly_rate, availability) VALUES
  ((SELECT user_id FROM users WHERE email = 'alwayson@test.com'),
   'Available any time.', 10,
   '{"mon":["00:00-23:59"],"tue":["00:00-23:59"],"wed":["00:00-23:59"],"thu":["00:00-23:59"],"fri":["00:00-23:59"],"sat":["00:00-23:59"],"sun":["00:00-23:59"]}'),
  ((SELECT user_id FROM users WHERE email = 'expert@test.com'),
   'Calculus PhD student.', 40,
   '{"mon":["08:00-20:00"],"tue":["08:00-20:00"],"wed":["08:00-20:00"],"thu":["08:00-20:00"],"fri":["08:00-20:00"],"sat":["08:00-20:00"],"sun":["08:00-20:00"]}'),
  ((SELECT user_id FROM users WHERE email = 'rareslot@test.com'),
   'Very busy, short slots only.', 15,
   '{"wed":["12:00-12:30"]}')
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO tutor_subjects (tutor_id, subject_id, skill_level) VALUES
  ((SELECT user_id FROM users WHERE email = 'alwayson@test.com'), (SELECT subject_id FROM subjects WHERE LOWER(name) = 'calculus'), 3),
  ((SELECT user_id FROM users WHERE email = 'expert@test.com'),   (SELECT subject_id FROM subjects WHERE LOWER(name) = 'calculus'), 5),
  ((SELECT user_id FROM users WHERE email = 'rareslot@test.com'), (SELECT subject_id FROM subjects WHERE LOWER(name) = 'calculus'), 4)
ON CONFLICT DO NOTHING;