-- Google Search Console, one connection per site (apps/web/lib/search-console). Someone who can edit the site signs
-- in with Google (read-only Search Console access) and picks the site's Search Console property. LogBeam keeps the
-- refresh token, sealed with LOGBEAM_SECRETS_KEY (AES-256-GCM), and reads the property's numbers from Google when a
-- report is opened: no search data is copied into LogBeam.
CREATE TABLE IF NOT EXISTS site_search_console (
  site_id        text PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE,
  -- The Google account that signed in, shown so people know whose access the site uses.
  google_email   text NOT NULL DEFAULT '' CHECK (char_length(google_email) <= 320),
  refresh_sealed text NOT NULL,
  -- The property read: 'sc-domain:example.com' (Domain) or 'https://example.com/' (URL prefix). Null until picked.
  property       text CHECK (char_length(property) <= 500),
  connected_by   text REFERENCES users(id) ON DELETE SET NULL,
  connected_at   timestamptz NOT NULL DEFAULT now(),
  -- Set when Google stopped accepting the token (access removed, password changed, app removed in the Google
  -- account): the site must be connected again. Cleared by a new connection.
  broken_at      timestamptz,
  broken_reason  text CHECK (char_length(broken_reason) <= 300)
);
