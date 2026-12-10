# Third-party notices: bundled logos

LogBeam shows each company's real logo. Two kinds ship inside the app (no third party is contacted at runtime):

- **One-colour marks** (`path` in `brand-icons.generated.ts`), from [Simple Icons](https://github.com/simple-icons/simple-icons),
  [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/): `simple-icons@16.40.0`; LinkedIn, OpenAI, Slack, Windows,
  Microsoft Edge, Bing, Outlook, Amazon and Amazon S3 from `simple-icons@11.15.0` (later releases removed them).
  Where a logo is one colour (GitHub, X, Stripe, Claude...) this mark is the logo.
- **Full-colour marks** (`public/logos/*.svg`), for logos whose real mark has several colours or a gradient (Google,
  Gemini, Chrome, Slack, Instagram...):
  - [SVG Logos](https://github.com/gilbarbara/logos) by Gil Barbara, CC0 1.0 (`@iconify-json/logos@1.2.21`);
  - [LobeHub Icons](https://github.com/lobehub/lobe-icons), MIT, © LobeHub (`@lobehub/icons-static-svg@1.107.0`):
    Meta AI, Mistral, Qwen, Kimi, Poe, ByteDance;
  - the companies' own artwork, in `scripts/brand-art/`: Dodo Payments (the favicon of dodopayments.com), Polar
    (the mark from the `@polar-sh/checkout` package, as on polar.sh) and Instagram (its glyph in Instagram's gradient).

The logos are trademarks of their respective owners. LogBeam shows them only to identify the
browser, operating system or website a visit came from, or a tool or service it works with (AI assistants and
crawlers, payment providers, web frameworks), and is not affiliated with or endorsed by them.

Regenerate both with
`node apps/web/scripts/generate-brand-icons.mjs <simple-icons-dir> <simple-icons-v11-dir> <iconify-logos-dir> <lobehub-dir>`
(each an unpacked `npm pack` of the package named above).
Device glyphs (desktop, phone, tablet) are drawn by LogBeam in `components/icons.tsx`.
