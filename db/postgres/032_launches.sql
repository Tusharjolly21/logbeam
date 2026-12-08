-- Launch mode: a time window around a launch (Product Hunt, Hacker News, X...) watched live and summed up
-- afterwards. See apps/web/lib/launches. Numbers are computed from the events at read time; only the window,
-- its labels and the optional public recap token are stored.
CREATE TABLE IF NOT EXISTS launches (
  id          text PRIMARY KEY,
  site_id     text NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  name        text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  platform    text NOT NULL CHECK (platform IN ('producthunt', 'hackernews', 'x', 'reddit', 'linkedin', 'other')),
  -- The launch post, shown as a link in the room and the recap. Empty when not given.
  post_url    text NOT NULL DEFAULT '' CHECK (char_length(post_url) <= 500),
  starts_at   timestamptz NOT NULL,
  ends_at     timestamptz NOT NULL,
  -- The goal counted as sign-ups, if any. A deleted goal leaves the launch without one.
  goal_id     text REFERENCES goals(id) ON DELETE SET NULL,
  -- Secret in the public recap URL (/recap/<token>); null while the recap is private.
  share_token text UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  CHECK (ends_at - starts_at <= interval '14 days')
);
CREATE INDEX IF NOT EXISTS launches_site_idx ON launches (site_id, starts_at DESC);
