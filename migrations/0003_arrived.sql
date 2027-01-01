-- When a month's file last held more messages than it had before: the last
-- time that something new arrived, in milliseconds since 1970.
ALTER TABLE months ADD COLUMN arrived INTEGER;

-- Every file was fetched once before this, and that was when it arrived.
-- The newest may have been asked for again since, with nothing new in it,
-- so theirs is left unknown until something is.
UPDATE months SET arrived = checked
	WHERE messages > 0 AND month < '2026-12';
