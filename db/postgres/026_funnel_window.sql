-- How long a visitor has from a funnel's first step to each later one, in days. 1 (the default,
-- and every funnel saved before this) keeps the old rule: all steps on the same UTC day.
ALTER TABLE funnels ADD COLUMN IF NOT EXISTS window_days smallint NOT NULL DEFAULT 1 CHECK (window_days BETWEEN 1 AND 30);
