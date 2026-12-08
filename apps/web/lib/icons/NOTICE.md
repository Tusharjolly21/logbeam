# Third-party notices: bundled logos

`brand-icons.generated.ts` contains logo path data from [Simple Icons](https://github.com/simple-icons/simple-icons),
released under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). No attribution is required;
it is kept here as a courtesy and for traceability.

- Most logos: `simple-icons@16.39.0`.
- LinkedIn, OpenAI, Slack, Windows, Microsoft Edge and Amazon: `simple-icons@11.14.0` (later releases removed them).

The logos are trademarks of their respective owners. LogBeam shows them only to identify the
browser, operating system or website a visit came from, or a tool or service it works with (AI assistants and
crawlers, payment providers, web frameworks), and is not affiliated with or endorsed by them.

Regenerate with `node apps/web/scripts/generate-brand-icons.mjs <simple-icons-dir> <v11-dir>`.
Device glyphs (desktop, phone, tablet) are drawn by LogBeam in `components/icons.tsx`.
