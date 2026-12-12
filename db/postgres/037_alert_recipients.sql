-- Extra addresses for a site's alert emails (apps/web lib/alert-emails): traffic alerts sent by email and the
-- "stopped counting" / "counted again" site health emails. Owners and admins always get those; these are people
-- outside the workspace, such as a developer or an agency. Nothing is sent to an address until its owner presses
-- Confirm in the email it gets, and every alert carries a link that stops them.
CREATE TABLE IF NOT EXISTS site_alert_recipients (
  id                 text PRIMARY KEY,
  site_id            text NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  email              text NOT NULL CHECK (email = lower(email) AND char_length(email) BETWEEN 3 AND 254),
  -- Who added it, shown in the confirmation email. Kept when that person leaves.
  added_by           text REFERENCES users(id) ON DELETE SET NULL,
  -- SHA-256 of the random token in the latest confirmation link: the token itself is never stored.
  confirm_token_hash text NOT NULL UNIQUE,
  confirm_sent_at    timestamptz NOT NULL,
  confirmed_at       timestamptz,
  -- Set when the person turns the alerts off (or says no in the confirmation email). The row stays, so the owner
  -- sees why and the address cannot be mailed again by sending the link again.
  stopped_at         timestamptz,
  -- Random, and stored as is because every alert carries it: it only stops this one address for this one site.
  stop_token         text NOT NULL UNIQUE CHECK (char_length(stop_token) BETWEEN 20 AND 100),
  created_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (site_id, email)
);
