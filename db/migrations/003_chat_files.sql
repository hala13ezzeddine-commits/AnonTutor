-- 003: the tutor and the student can share a photo or a PDF in the chat.
-- The file itself is uploaded over HTTP (multer) and saved in uploads/chat/; this table keeps its details.
-- Socket.IO only announces the new message.

CREATE TABLE IF NOT EXISTS message_files (
  message_id  BIGINT       PRIMARY KEY REFERENCES messages(message_id) ON DELETE CASCADE,
  file_name   VARCHAR(255) NOT NULL CHECK (length(btrim(file_name)) > 0),
  storage_key VARCHAR(255) NOT NULL UNIQUE,
  mime_type   VARCHAR(50)  NOT NULL CHECK (mime_type IN ('application/pdf', 'image/png', 'image/jpeg')),
  size_bytes  INT          NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  uploaded_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- A file message may have no text (the caption is optional), so the body may now be empty.
-- "A message has text OR a file" is checked in messageService, inside the same transaction.
ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_body_check;
ALTER TABLE messages ADD CONSTRAINT messages_body_check CHECK (char_length(body) <= 4000);
ALTER TABLE messages ALTER COLUMN body SET DEFAULT '';
