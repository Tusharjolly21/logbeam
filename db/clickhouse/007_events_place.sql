-- Where visitors are, below the country: the region (state, province) and city by name, as the hosting
-- network worked them out from the connection. The IP address is never stored. Older rows keep ''.
ALTER TABLE logbeam.events ADD COLUMN IF NOT EXISTS region LowCardinality(String) DEFAULT '' AFTER country;
ALTER TABLE logbeam.events ADD COLUMN IF NOT EXISTS city LowCardinality(String) DEFAULT '' AFTER region;
