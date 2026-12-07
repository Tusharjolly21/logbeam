-- Teams (packages/auth teams module): invitations by email and member management.

-- When someone joined, shown on the members page. Existing rows get the time this runs.
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS memberships_user_idx ON memberships (user_id);

-- A pending invitation. Only a SHA-256 hash of the emailed token is stored, so a database leak
-- cannot be replayed as links. Accepting deletes the row and adds the membership together.
-- Owners are never invited: a workspace gets a new owner only by transfer.
CREATE TABLE IF NOT EXISTS workspace_invites (
  id           text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  email        text NOT NULL,
  role         text NOT NULL CHECK (role IN ('admin', 'viewer')),
  token_hash   text NOT NULL UNIQUE,
  invited_by   text REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL
);
-- One open invitation per address and workspace: inviting again replaces the link.
CREATE UNIQUE INDEX IF NOT EXISTS workspace_invites_email_idx ON workspace_invites (workspace_id, lower(email));
