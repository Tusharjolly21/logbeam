-- Access tokens can now add goals, funnels and chart notes (analytics:write), or only chart notes
-- (notes:write, for deploy pipelines). Nothing a token does can delete data.
-- 005 created the column CHECK with Postgres' default name; this widens it. Safe to run again.
ALTER TABLE access_tokens DROP CONSTRAINT IF EXISTS access_tokens_scopes_check;
ALTER TABLE access_tokens ADD CONSTRAINT access_tokens_scopes_check
  CHECK (cardinality(scopes) > 0 AND scopes <@ ARRAY['analytics:read', 'analytics:write', 'notes:write']);
