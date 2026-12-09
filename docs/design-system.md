# LogBeam design system

Calm, neutral and classic. Apple-style greys, one blue accent, white cards on a light grey page (near-black cards on a dark page). Content sits in "trays": a slightly darker rounded frame around a white card, used for KPI tiles and data tables. Colour is kept for meaning: the blue line, six tones that tint the ranked bars, and green and red for change.

Everything lives in `apps/web/app/globals.css`. Use tokens and the shared classes below. Do not add raw hex colours or one-off card styles in components.

## Tokens

| Token | Use |
| --- | --- |
| `surface-0` / `surface-1` / `surface-2` | Page canvas, cards, hover and inset areas |
| `tray`, `pill` | Grey frame around white content; the white pill inside a segmented control |
| `line`, `line-strong` | Borders and dividers |
| `ink`, `muted` | Primary and secondary text (both pass AA on `surface-1`) |
| `accent` | The one blue: links, the chart line, primary button, active states |
| `--tone-blue/red/purple/teal/green/orange` | Bar tints. Each overview panel has its own: pages blue, sources red, devices purple, countries teal, events and goals green. `--bar-mix` sets how strong |
| `good`, `warning`, `critical` | Status only |
| `--shadow-card`, `--shadow-pop` | Cards, menus and tooltips |

Light and dark are two sets of the same names. The theme follows the system until someone uses the toggle; the choice is saved in `localStorage` under `logbeam-theme`.

Type: Inter Variable for everything, tight tracking on large numbers. Radii: 20px for cards and trays, 12px for controls, pills for tabs and chips.

## Shared classes (`@layer components`)

`card`, `tray` with `tray-body`, `dtable` (data table inside a tray), `inset`, `btn` with `btn-primary`, `btn-danger`, `btn-sm`, `field`, `chip`, `seg` with `seg-pill`, `row-hover`, `skeleton`.

## Shared components

`AppHeader`, `PageContainer`, `PageTitle` (every signed-in page), `Card`, `EmptyState`, `ErrorPanel`, `Notice`, `Segmented` (every tab strip and toggle), `Kpi` (tray tile), `BarList` with `MarkTile`, `VisitorAvatar`, `CodeBlock`, `Menu`, `Logo`, `CountUp`, `Skeleton`.

Line icons: 16px stroke icons live in `apps/web/components/icons.tsx` (stroke 1.4, decorative, always next to text). Every section and heading leads with one, so a screen can be scanned before it is read: the sidebar (`SITE_NAV` in `components/shell/nav.ts` carries each page's icon), `Card` titles (`icon` plus a panel `tone`), `Kpi` labels (`icon`) and `BarList` column headers (`keyIcon`, `countIcon`; Visitors always shows the person icon). `IconTile` puts an icon on a small rounded tile. Tiles are monochrome (quiet grey tile, ink icon) everywhere since Dec 9: a `tone` passed to it is ignored, so pages never turn into a rainbow of tints. Colour stays for data (the chart line, bars, deltas) and for brand logos. Section headings use `SectionTitle` (an icon tile plus the title; `Card` uses it too), page titles take `icon` on `PageTitle` and `AuthCard`, the workspace sidebar (`WORKSPACE_NAV`) carries icons like the site sidebar, and sign-in fields show their icon inside the input with `IconField`. Names of products and companies (AI assistants and crawlers, payment providers, frameworks) always show their logo: `BrandMark` and `BrandChip` in `components/brand-chip.tsx` draw the bundled logo, or a monogram for the few Simple Icons does not have (Dodo Payments, Polar); `brandForCompany` maps a crawler's company to its logo. The same icon means the same thing everywhere: pages file, sources link, devices monitor, countries globe, views eye, events bolt, revenue coin, goals target, funnels funnel, AI crawlers bot.

Logo: "Horizon", a half-sun sliced by two curved beams whose tails trail off to the right, defined once in `apps/web/lib/brand/brand.ts`. `Logo` and `LogoMark` draw it in the text colour (ink in light mode, white in dark) with the sun's flat foot on the wordmark's baseline. The favicon, app icons, share image, email mark and the lockups in `docs/brand/` are generated from that file with `pnpm --filter @logbeam/web brand`; `lib/brand/brand.test.ts` fails if a committed file no longer matches. The logo stays monochrome; the blue accent is for the interface.

Icons: rows show a real logo wherever we know one. Browser, OS, device and well-known source logos (Google, DuckDuckGo, X, GitHub, Reddit, Hacker News, ChatGPT, Claude, Perplexity, Gemini...) are bundled in `lib/icons/brand-icons.generated.ts` and drawn inline, so they need no network, work offline and leak nothing; near-black marks follow the text colour so they stay visible in dark mode. Any other source domain falls back to its favicon from `/api/icons/site/<domain>`, which fetches Google's favicon service server-side (visitors' browsers never contact it), caches for a week and 404s on failure, and the last resort is a letter tile. Set `LOGBEAM_REMOTE_ICONS=off` to never contact an icon service. The bundled logos come from Simple Icons (CC0-1.0), see `apps/web/lib/icons/NOTICE.md` and regenerate them with `apps/web/scripts/generate-brand-icons.mjs`.

Maps: the world is drawn as dots, one every 2 degrees of land (Antarctica left out), from `lib/geo/world.generated.ts`. `WorldMap` (`components/world-map.tsx`) is the flat dotted map, plain SVG drawn on the server: countries with visitors are tinted in the panel tone on a square-root scale (`shadeLevels`), each has a tooltip, and with `href` each is a link. It sits in the Countries panel (click a country to filter), on the visitor profile with a pin (`pin`), and on the landing page. `Globe` (`components/globe.tsx`) is the dotted globe on a canvas: a pin per country that pulses, a ring when `flash` names a country, drag or arrow keys to turn it. It reads its colours from the theme and follows it, stops drawing off screen or in a hidden tab, and holds still under reduced motion. Realtime shows it with the active visitors' countries (`countries` in the realtime snapshot) and flashes a country when a new event arrives from it; the landing page loads it only when its section is reached. Country positions are the centre of each country's biggest piece of land, with tiny countries placed by hand. The data comes from Natural Earth (public domain) via world-atlas, see `apps/web/lib/geo/NOTICE.md`; regenerate it with `apps/web/scripts/generate-world-map.mjs`.

Pure helpers with tests: `lib/icons/` (which icon a row gets: brands, hosts and names; safe URLs; the favicon fetch), `lib/dashboard/marks.ts` (letter tiles for sources and browsers, computed locally so no referrer reaches an icon service), `lib/journeys/avatar.ts` (the face of a visitor), `lib/chart.ts` (smooth line paths), `lib/geo/` (decoding the dots, projections, map layers, globe pins and turning).

## Motion

Motion is spring based (framer-motion) and explains a change. The pill in `Segmented` and the site tabs springs to the chosen option (one `layoutId` per control). KPI tiles that can be selected lift on hover and press in on tap. Chart dots pop in after the line is drawn and the hover dot springs between points. Numbers spring to their new value without re-rendering React. The realtime feed and active pages reorder with `layout`. Everything stops under `prefers-reduced-motion`, and the first paint always shows final values, so nothing is wrong without JavaScript.

## Landing page

`/` shows the public landing page (`components/landing/`) to signed-out visitors and sends signed-in people to the dashboard (`lib/marketing/home.ts`). Its words live in `lib/marketing/content.ts`; only claim what ships. Prices come from the billing catalog (`lib/marketing/pricing.ts`), so the page cannot drift from checkout. The hero is the real overview (`Kpi`, `LineChart`, `BarList`, `Segmented`) fed with seeded sample data (`lib/marketing/demo.ts`) and labelled as such. Motion: CSS `anim-rise` entrances on a sampled spring (`--ease-spring`) so the page is complete without JavaScript; `Reveal` springs in only what is still below the fold; the looping demos run only while on screen and never under reduced motion. It is the only indexed page (`robots.ts`, `sitemap.ts`, JSON-LD in `app/page.tsx`).

## App shell (Dec 9)

Every signed-in page sits in `components/shell`: a 248px sidebar beside the page, which floats in one raised rounded panel ("inset canvas") on wide screens. The sidebar holds the logo and theme toggle, the site switcher (with the install state and visitors online under it), search (Cmd+K), the site's pages in groups (`SITE_NAV`: Overview, Realtime, Launch; Audience; Conversions; AI; Performance) with Settings pinned at the foot, and your account at the bottom (`UserMenu variant="row"`, opening upward). Pages that are not a site's use `WorkspaceShell` and `WORKSPACE_NAV` (All websites, Members, Billing, AI access, Notifications, Account). Below `lg` the sidebar slides in from the left over a scrim, opened from a slim top bar. The current row carries a raised pill that springs between rows.

Each page starts with `PageHeader`: its title on the left and its controls on the right in one row (filter and segments, the date range as one `RangeMenu` dropdown, export, refresh). The date range keeps following you from page to page.

Form controls: never the browser's native select. `Select` (`components/select.tsx`) is a field-styled button with a floating list (check marks, optional icons and hints, arrow keys, type to jump) that posts its value with `name` like a native one. Text fields focus with a soft halo that fades in (`.field`); the global focus outline skips them so they never get a hard double ring.

### Site settings (Dec 9)

Site settings are split into one page per topic under `/dashboard/<siteId>/settings/<path>`, listed in `components/shell/settings-nav.ts` (`SITE_SETTINGS_NAV`). `settings/layout.tsx` draws the title and the settings menu: a grouped column beside the page from `lg`, one sideways row above it on narrow screens. Add a settings page by adding its folder and one entry to that list; a test checks every entry has a page.
