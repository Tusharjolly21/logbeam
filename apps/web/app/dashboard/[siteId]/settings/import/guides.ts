import type { ImportSource } from "@/lib/imports";

export interface SourceGuide {
  name: string;
  /** What the export is, in a few words, under the source's name. */
  blurb: string;
  accept: string;
  steps: string[];
  code?: { label: string; text: string };
  note: string;
}

const UMAMI_QUERY = `\\copy (
  SELECT e.event_id, e.session_id, e.visit_id, e.created_at, e.hostname,
         e.url_path, e.url_query, e.referrer_domain,
         e.utm_source, e.utm_medium, e.utm_campaign, e.utm_content, e.utm_term,
         e.event_type, e.event_name,
         s.browser, s.os, s.device, s.country, s.distinct_id
  FROM website_event e JOIN session s ON s.session_id = e.session_id
  WHERE e.website_id = 'YOUR-WEBSITE-ID'
  ORDER BY e.created_at
) TO 'umami-events.csv' WITH CSV HEADER`;

/** How to get each tool's raw events out, in the words the import page shows. */
export const SOURCE_GUIDES: Record<ImportSource, SourceGuide> = {
  umami: {
    name: "Umami",
    blurb: "Every visit and event, as a CSV from its database",
    accept: ".csv,.gz,text/csv,application/gzip",
    steps: [
      "Find your website id in Umami under Settings, Websites, Edit.",
      "Run this query with psql against Umami's database, with your website id in place of YOUR-WEBSITE-ID. It writes umami-events.csv.",
      "Upload the file below. Gzip it first (gzip umami-events.csv) if it is larger than 95 MB.",
    ],
    code: { label: "psql", text: UMAMI_QUERY },
    note: "Page views and custom events are imported. On Umami versions without the utm_ or hostname columns, leave those out of the query: campaigns are then read from the page address.",
  },
  posthog: {
    name: "PostHog",
    blurb: "Page views and custom events, from a JSON Lines export",
    accept: ".jsonl,.json,.ndjson,.gz,application/json,application/gzip",
    steps: [
      "In PostHog, open Data pipelines, Destinations, and add an S3 batch export of events in JSON Lines format with a start date as far back as you want.",
      "Download the files it writes to your bucket.",
      "Upload them below one at a time. Files ending in .gz can be uploaded as they are.",
    ],
    note: "$pageview events and your own custom events are imported. PostHog's automatic events, such as autocapture clicks and $pageleave, are skipped.",
  },
  plausible: {
    name: "Plausible",
    blurb: "Daily totals, from its ZIP export",
    accept: ".zip,application/zip,application/x-zip-compressed",
    steps: [
      "In Plausible, open your site's settings, then Imports & Exports, and choose Export to CSV.",
      "Plausible emails you a link to a ZIP file when the export is ready. Download it.",
      "Upload the ZIP below as it is, without unpacking it.",
    ],
    note: "Plausible exports daily totals, not single visits, so imported days show in reports without filters: visitors, page views, pages, sources, campaigns, countries, devices, bounce rate and custom events. Filtered reports, goals, funnels and visitor lists use what LogBeam collects. Days are read in this site's time zone, and days LogBeam already has are left out.",
  },
};
