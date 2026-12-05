-- The time zone a site's dashboard shows times in (IANA name). Counting stays per UTC day.
ALTER TABLE sites ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'UTC' CHECK (char_length(timezone) BETWEEN 1 AND 64);
