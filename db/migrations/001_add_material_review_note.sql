-- 001: let admins explain why a material was rejected.
ALTER TABLE study_materials
  ADD COLUMN IF NOT EXISTS review_note TEXT
  CHECK (review_note IS NULL OR char_length(review_note) <= 500);