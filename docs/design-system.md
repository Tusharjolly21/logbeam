# LogBeam design system

The dashboard (`apps/web`) has one visual idea: a beam of light. Surfaces are quiet, cool and low-contrast, so the beam gradient (violet to cyan) is the only loud thing: the chart line, the logo mark, the primary button and the soft glow behind the header.

Everything lives in `apps/web/app/globals.css`. Use tokens and the shared classes below. Do not add raw hex colours or one-off card styles in components.

## Tokens

| Token | Use |
| --- | --- |
| `surface-0` / `surface-1` / `surface-2` | Page canvas, cards, inset areas (code, chips) |
| `line`, `line-strong` | Borders and dividers |
| `ink`, `muted` | Primary and secondary text (both pass AA on `surface-1`) |
| `accent`, `accent-2` | Beam ends, violet and cyan. Gradient: `var(--beam)` |
| `good`, `warning`, `critical` | Status only |
| `--bar`, `--bar-strong` | Ranked-list bars |
| `--shadow-card`, `--shadow-pop` | Cards, menus and tooltips |

Light and dark are two sets of the same names. The theme follows the system until someone uses the toggle; the choice is saved in `localStorage` under `logbeam-theme`.

Type: Bricolage Grotesque (`font-display`) for titles and big numbers, Instrument Sans for everything else. Radii: 16px for cards, 12px for controls, pills for chips.

## Shared classes (`@layer components`)

`card`, `inset`, `btn` with `btn-primary`, `btn-danger`, `btn-sm`, `field`, `chip`, `segmented` (tabs and toggles), `row-hover`, `skeleton`.

## Shared components

`AppHeader`, `PageContainer`, `PageTitle` (every signed-in page), `Card`, `EmptyState`, `ErrorPanel`, `Notice`, `CodeBlock`, `Menu`, `Logo`, `CountUp`, `Skeleton`, `BarList`.

## Motion

Motion explains a change; it is not decoration. The chart line draws once, ranked bars grow once, numbers count up when a new date range loads, and the live feed flashes new rows. Everything stops under `prefers-reduced-motion`. The first paint always shows final values, so nothing is wrong without JavaScript.
