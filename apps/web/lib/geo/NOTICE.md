# Map data

`world.generated.ts` is derived from [Natural Earth](https://www.naturalearthdata.com/) 1:110m admin 0
countries, which are in the public domain, as packaged by
[world-atlas](https://github.com/topojson/world-atlas) 2.x (ISC license, Copyright 2013-2019 Michael Bostock).
Country codes are matched with i18n-iso-countries 7.x (MIT). Neither package is a dependency of the app:
they are only used to generate the file.

Regenerate with `node apps/web/scripts/generate-world-map.mjs <dir>`, where `<dir>/node_modules` has
world-atlas@2, topojson-client@3, d3-geo@3 and i18n-iso-countries@7.

Borders on the 1:110m map are simplified and some are disputed; the map shows dots, not borders, and a
country's dots follow Natural Earth's de facto boundaries.
