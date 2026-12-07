-- Account page (packages/auth): an optional display name, shown on the members page.
ALTER TABLE users ADD COLUMN IF NOT EXISTS name text;
