# now

Source code for [now.lunamustfa.com](https://now.lunamustfa.com), a self-updating web page that reports a person's current location and a statistical summary of their year. Measures include travel, steps, music, films, meetings and writing. Each finished year is retained on its own page.

## Architecture

The system has three parts.

1. **Collectors.** An [iPhone app](docs/sources.md#iphone) sends location, steps, floors climbed, music and, optionally, heart rate. A [Mac helper](docs/sources.md#mac) sends flights, meeting totals, dictation counts, and counts of Claude Code messages, WhatsApp messages and emails every ten minutes. Both authenticate with a shared token.
2. **Server.** Netlify functions validate and store incoming data, and retrieve weather, films, writing and GitHub contributions from external services. Each source is optional and is implemented as a separate module in `netlify/functions/now-lib/sources`.
3. **Page.** A static page in `now/` displays the public data. Sources that are not connected are omitted.

## Privacy

Public data is restricted to the fields listed in `netlify/functions/now-lib/contract.mjs`. Location is reported no more precisely than town and country. Flights are shown after landing unless configured otherwise. Most other sources are published as totals; recent songs and films are shown by title. Further detail is given in [docs/sources.md](docs/sources.md#whats-public).

## Local preview

Node 22.13 or later is required. The following commands run the page with fictional data:

    npm ci
    npm run now -- --sample

The page is served at `http://localhost:8787`. A finished year can be viewed at `http://localhost:8787/?sample&year=2026`.

## Deployment

1. In `now/config.json`, set `name`, `title`, `description`, `homeUrl` and `firstYear`. Entries removed from `cubes` are also removed from the public data.
2. Update the title and description in `now/index.html`. The page asks search engines not to index it; remove the `robots` line to permit indexing.
3. Create a Netlify site:

       npx netlify-cli login
       npx netlify-cli sites:create

4. Generate the token used by the collectors and store a copy securely:

       openssl rand -hex 32
       npx netlify-cli env:set NOW_INGEST_TOKEN <token>

5. Configure any of the following sources that are required:

       npx netlify-cli env:set GITHUB_USERNAME <username>
       npx netlify-cli env:set LETTERBOXD_USERNAME <username>
       npx netlify-cli env:set WRITING_FEED <RSS address>

6. Deploy the site. The page remains empty until data is received.

       npx netlify-cli deploy --prod

7. Install the [iPhone app](docs/sources.md#iphone) and the [Mac helper](docs/sources.md#mac) as required.

Configuration of each source is documented in [docs/sources.md](docs/sources.md).

## Tests

    npm test

## Licence

The code is released under the [MIT licence](LICENSE). The bundled typeface and datasets retain their [original licences](now/assets/licences/LICENCES.txt).

## Data sources

| Data | Source |
|---|---|
| Towns (reduced dataset) | [GeoNames](https://www.geonames.org), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Map | [Natural Earth](https://www.naturalearthdata.com) |
| Airports | [OurAirports](https://ourairports.com/data/) |
| Mountains | [Wikidata](https://www.wikidata.org) |
| Weather | [Open-Meteo](https://open-meteo.com), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

The typeface is [Familjen Grotesk](https://fonts.google.com/specimen/Familjen+Grotesk).
