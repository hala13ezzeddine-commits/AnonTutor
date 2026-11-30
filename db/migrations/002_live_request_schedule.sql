-- 002: live requests are scheduled sessions. The student picks a time slot (e.g. Monday 12:30-14:00),
-- and only tutors whose weekly availability covers that slot are matched.

ALTER TABLE help_requests ADD COLUMN IF NOT EXISTS live_start TIMESTAMPTZ;
ALTER TABLE help_requests ADD COLUMN IF NOT EXISTS live_end   TIMESTAMPTZ;

-- Existing live requests (created before this migration) get a 1-hour slot ending at their deadline.
UPDATE help_requests
   SET live_start = deadline - INTERVAL '1 hour', live_end = deadline
 WHERE help_mode = 'live' AND live_start IS NULL;

-- Live ⇔ has a slot, and the slot ends after it starts. Async requests have no slot.
ALTER TABLE help_requests DROP CONSTRAINT IF EXISTS chk_live_schedule;
ALTER TABLE help_requests ADD CONSTRAINT chk_live_schedule CHECK (
  (help_mode = 'live') = (live_start IS NOT NULL AND live_end IS NOT NULL)
  AND (live_end IS NULL OR live_end > live_start)
);

-- Speeds up "is this tutor already booked at that time?"
CREATE INDEX IF NOT EXISTS idx_help_requests_live_slot ON help_requests (live_start, live_end) WHERE help_mode = 'live';
