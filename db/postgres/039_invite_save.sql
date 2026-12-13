-- Saving an invitation checks the workspace's seats and open invitations in the same step.
-- Before this, the app counted members and invitations and then saved, so two invitations sent
-- at the same moment could both pass the count and go over the plan's seats.
--
-- The advisory lock (one per workspace, released at the end of the statement's transaction)
-- makes concurrent saves for a workspace take turns. Under READ COMMITTED each statement in a
-- VOLATILE plpgsql function sees rows committed before it started, so the counts include an
-- invitation another save committed while this one waited for the lock.
--
-- Returns 'saved', 'no_seats' or 'too_many_invites'. An open invitation for the same address is
-- replaced, so it never counts against itself. A null seat limit means no limit.
CREATE OR REPLACE FUNCTION workspace_invite_save(
  p_id text,
  p_workspace_id text,
  p_email text,
  p_role text,
  p_token_hash text,
  p_invited_by text,
  p_created_at timestamptz,
  p_expires_at timestamptz,
  p_seat_limit integer,
  p_max_open integer
) RETURNS text
LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  v_members integer;
  v_open integer;
  v_live integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('workspace_invite_save:' || p_workspace_id, 0));

  SELECT count(*) INTO v_members FROM memberships WHERE workspace_id = p_workspace_id;
  SELECT count(*), count(*) FILTER (WHERE expires_at > p_created_at)
    INTO v_open, v_live
    FROM workspace_invites
   WHERE workspace_id = p_workspace_id AND lower(email) <> lower(p_email);

  IF v_open >= p_max_open THEN
    RETURN 'too_many_invites';
  END IF;
  IF p_seat_limit IS NOT NULL AND v_members + v_live + 1 > p_seat_limit THEN
    RETURN 'no_seats';
  END IF;

  INSERT INTO workspace_invites (id, workspace_id, email, role, token_hash, invited_by, created_at, expires_at)
  VALUES (p_id, p_workspace_id, p_email, p_role, p_token_hash, p_invited_by, p_created_at, p_expires_at)
  ON CONFLICT (workspace_id, lower(email)) DO UPDATE SET
    id = EXCLUDED.id, email = EXCLUDED.email, role = EXCLUDED.role, token_hash = EXCLUDED.token_hash,
    invited_by = EXCLUDED.invited_by, created_at = EXCLUDED.created_at, expires_at = EXCLUDED.expires_at;
  RETURN 'saved';
END;
$$;
