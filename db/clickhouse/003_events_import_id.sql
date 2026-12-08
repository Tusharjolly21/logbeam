-- Rows brought in from another analytics tool carry the id of their import (site_imports.id in Postgres),
-- so an import can be undone with one delete. Rows the collector writes keep the default ''.
ALTER TABLE logbeam.events ADD COLUMN IF NOT EXISTS import_id String DEFAULT '';
