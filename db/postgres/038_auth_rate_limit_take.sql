-- Atomic "count this attempt if it is within the limit" for the shared attempt limiter
-- (packages/auth postgres-limiter.ts take()). Checking and counting in two statements let a burst of
-- simultaneous attempts all pass the check before any of them was counted. Here an advisory lock on
-- the key serialises callers, and the count runs after the lock is held (each statement in a volatile
-- function sees rows committed before it starts), so of N simultaneous callers exactly the first
-- `p_max` minus those already counted get true. A refused attempt writes nothing.
CREATE OR REPLACE FUNCTION auth_rate_limit_take(p_key text, p_at timestamptz, p_since timestamptz, p_max int, p_expire_before timestamptz)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  n int;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_key, 0));
  SELECT count(*) INTO n FROM auth_rate_limits WHERE key_hash = p_key AND at > p_since;
  IF n >= p_max THEN
    RETURN false;
  END IF;
  DELETE FROM auth_rate_limits WHERE at < p_expire_before;
  INSERT INTO auth_rate_limits (key_hash, at) VALUES (p_key, p_at);
  RETURN true;
END;
$$;
