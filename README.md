# now

Code for my [now page](https://now.lunamustfa.com).

## Run it

Needs Node 22.13 or later. This uses made-up data:

    npm ci
    npm run now -- --sample

Open http://localhost:8787. A finished year has its own page, at http://localhost:8787/?sample&year=2026.

## Set it up

1. In `now/config.json`, change `name`, `title`, `description` and `homeUrl`. Set `firstYear` to the first year you want to show. Take anything you don't want out of `cubes`, which also takes it out of the public data.
2. Change the title and description in `now/index.html` to match. The page asks search engines not to list it. Remove the `robots` line if you want it listed.
3. Put it on Netlify:

       npx netlify-cli login
       npx netlify-cli sites:create

4. Make a token, and keep it somewhere safe. Your phone and Mac need it to send data.

       openssl rand -hex 32
       npx netlify-cli env:set NOW_INGEST_TOKEN <the token>

5. Set the sources that need only a name or an address. Leave out any you don't use.

       npx netlify-cli env:set GITHUB_USERNAME <your username>
       npx netlify-cli env:set LETTERBOXD_USERNAME <your username>
       npx netlify-cli env:set WRITING_FEED <your blog's RSS address>

6. Deploy it. The page stays empty until something sends data.

       npx netlify-cli deploy --prod

7. For your place, steps, floors climbed and music, put the [iPhone app](docs/sources.md#iphone) on your phone.
8. For flights, meetings, dictation and Claude Code, install the [Mac helper](docs/sources.md#mac).

More detail in [docs/sources.md](docs/sources.md).

## Tests

    npm test

## Licence

The code is under the [MIT licence](LICENSE). The font and data in the repo keep their [own licences](now/assets/licences/LICENCES.txt).

Data: towns from [GeoNames](https://www.geonames.org) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), cut down), map from [Natural Earth](https://www.naturalearthdata.com), airports from [OurAirports](https://ourairports.com/data/), mountains from [Wikidata](https://www.wikidata.org), weather from [Open-Meteo](https://open-meteo.com) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Type: [Familjen Grotesk](https://fonts.google.com/specimen/Familjen+Grotesk).
