# Sources

Every source is optional. Whatever isn't connected is left off the page.

| Shows | Comes from | You need |
|---|---|---|
| Place, steps, floors climbed, music | The iPhone app in `tools/now/phone` | A Mac with Xcode and an iPhone on iOS 26 or later |
| Heart rate: latest, and the year's highest | The same app, from Health | A watch that saves heart rate to Health |
| Days in each country and town | Your place each day, and your flights | Either of those |
| Weather | Open-Meteo, from your town | Nothing. It's free for non-commercial sites, and has to be credited on the page |
| Flights and the map | Flighty for Mac | Flighty |
| Meetings | Your Mac's calendar, and Granola if you have a key for it | A Mac |
| Films | Your Letterboxd feed | `LETTERBOXD_USERNAME`. Check their terms allow your use |
| Words published | An RSS or Atom feed with whole posts in it | `WRITING_FEED` |
| Contributions | Your public GitHub graph. It includes private work if your profile does | `GITHUB_USERNAME` |
| Words dictated | Wispr Flow for Mac | Wispr Flow |
| Messages to Claude | Claude Code in the terminal on your Mac | Claude Code |
| WhatsApps sent | WhatsApp for Mac | WhatsApp for Mac, linked to your phone |
| Emails sent and received | Apple Mail | Your accounts set up in Mail |
| Hottest and coldest day, rainy days | Open-Meteo, from the towns you were in | Nothing |
| Tabs open | A tab organiser of your own on your Mac. Not included | `tabOrganiser` in `sync.json` |

The other settings are in `.env.example`.

## iPhone

A paid Apple developer account is best. With a free one the app stops after 7 days and has to be put on again.

1. Install the project maker and go to the app:

       brew install xcodegen
       cd tools/now/phone

2. Make a file there called `Local.xcconfig`. Git ignores it.

       NOW_BUNDLE_ID = com.yourname.nowpage
       DEVELOPMENT_TEAM = <your team ID>
       NOW_SITE = example.com

3. Run `xcodegen`, open `NowPhone.xcodeproj`, choose your phone and press play.
4. In the app, paste your token and tap **Allow access and send**. Choose **Change to Always Allow** for location, and **All Recorded Data and Future Data** if Health asks how much to share.
5. For songs you stream as well as those in your library, open the app's identifier in your Apple developer account, go to **App Services** and tick **MusicKit**. This needs a paid account.
6. **Places from photos** is off until you turn it on. It works out where you were on each day of this year and last. Apple Maps is asked which town each position is in. Your site gets the date, town and country, never a photo or a position.
7. **Heart rate** is also off until you turn it on. Your site gets the latest reading and the highest of each year, and no others. The page shows the latest only for three hours.

Don't swipe the app away in the app switcher: iOS stops waking it until you open it again. When you update it, install over the top rather than deleting it first, or it loses its count of music.

Top artists and the most played song are this year's. The phone app counts each new play from when it's first opened, and shows nothing until something has been played twice.

A rainy day is one with at least 1 mm of rain in a town you were in. The count appears once every day but the last week has been looked up.

Height is worked out from floors, at about 3 metres each, which is how Apple counts them.

## Mac

Needs Node 22.13 or later, and Apple's command line tools (`xcode-select --install`).

1. Make `~/.config/now/sync.json`:

       { "url": "https://example.com/now/ingest", "flighty": true, "granolaEmail": "", "tabOrganiser": "" }

   `granolaEmail` is the address you use in Granola. `tabOrganiser` is a folder. Leave either empty if you don't use it.

2. Put your token in the Keychain. It asks for it, so it isn't kept in your shell's history.

       security add-generic-password -U -s now-page -a token -w

   For Granola, do the same with `-a granola` and an API key from its settings.

3. See what it would send, then install it. It runs every ten minutes.

       node tools/now/mac/sync.mjs --dry-run
       tools/now/mac/install.sh

   Remove it with `tools/now/mac/install.sh --remove`.

Things to know:

- Only landed flights are sent. The one you're on is sent too, but the page shows it only if `NOW_SHOW_IN_AIR` is `on`. Later flights are never sent.
- Meetings are sent as totals: how many, and how many hours.
- Dictation covers every device on your Wispr Flow account. Its counts come from a file that isn't documented, so an update could stop them.
- Claude messages are the ones typed in Claude Code on this Mac, not claude.ai, the desktop app or a phone.
- For WhatsApp, only the date and kind of each message you sent are read. For Mail, it's dates, folders and sender addresses; the addresses are used to recognise your own and never leave the Mac. Only the number per day is sent, never names, subjects or messages. macOS asks for Full Disk Access before the helper can open Mail.
- Junk and drafts aren't counted as email received; the bin is.
- Dictation, Claude, tabs, WhatsApp and email are read only if `dictated`, `claude`, `tabs`, `whatsapp` and `emails` are in `cubes`.

## Music hours

The app makes an estimate, starting from its first opening. Each day it takes the larger of two counts: plays in your library, and new songs in the list your Apple Music account played last. It usually runs low, because Apple's list has no times and seems to show a repeated song once.

For the real figure:

1. At privacy.apple.com, choose **Request a copy of your data**, then only **Apple Media Services information**. It can take days.
2. Add it up on your Mac. This sends nothing:

       node tools/now/mac/music-export.mjs <the zip>

3. If the hours look right, run it again with `--send` on the end. Only the hours for each month are sent, and they replace the estimate for those months.

Apple doesn't say how that file is laid out. If it isn't as expected, the tool stops and lists the columns.

## Days by hand

A date counts for every place you were in, so the days can add up to more than the year. Trains and flat phones leave gaps. The Mac helper sends corrections from `~/.config/now/days.json`:

    [{ "from": "2027-03-03", "to": "2027-03-09", "countryCode": "PT", "city": "Lisbon" }]

- A range replaces what was known for its days, except flights landing or leaving on them.
- Ranges can overlap, and all of them count.
- `"also": true` adds a place to those days instead of replacing them.
- `XZ` is the country code for a day at sea. Leave out the city.

Places from the phone and photos are only ever towns in the GeoNames table, of about 15,000 people or more. Anywhere smaller is shown as its country. By hand you can name anywhere.

## Films by hand

If you don't use Letterboxd, put films in `~/.config/now/films.json`:

    [{ "title": "Playtime", "year": 1967, "watchedOn": "2027-01-02", "rating": 5 }]

## Anything else that can make a web request

    curl https://example.com/now/ingest -H "authorization: Bearer $NOW_INGEST_TOKEN" \
      -d '{"films":[{"title":"Playtime","year":1967,"watchedOn":"2027-01-02","rating":5}]}'

Each file in `netlify/functions/now-lib/sources` shows what it accepts. To take a source out, delete its line in `netlify/functions/now-lib/app.mjs`. To add one, copy a file in `sources` and add its fields to `contract.mjs`.

## Colours, widgets and type

- `palettes` in `now/config.json` lists the colour sets, and `palette` picks one by number. Add `?palette=2` to the address to try another.
- `widgets` is the order of the boxes. The top of `now/widgets/travel.js` says how to write one.
- `profiles` points a credit at the foot of the page to your own profile, such as `{ "films": "https://letterboxd.com/you/" }`. The keys are the `for` names in `sources`, near the top of `now/now.js`.
- `blogHosts` lists the sites that links to your posts may go to.
- The headings were drawn with Sentient in mind. Its licence doesn't let the file be shared here, so they're set in Georgia. To use it, download it from https://www.fontshare.com/fonts/sentient, save it as `now/assets/Sentient-Medium.woff2`, and in the Sentient line of `now/now.css` replace `local("Georgia")` with `url(assets/Sentient-Medium.woff2) format("woff2")`. Its licence doesn't let you commit it to a public repo either.

## Where it's served

The page is at `/` and at `/now/`. To add it to a site you already have, copy `now/`, `netlify/functions/` and `tools/now/` into it, add the dependency in `package.json`, and copy everything from `netlify.toml` except the redirect from `/`. It's then at `/now/`.

A finished year is at `?year=2026`. `netlify.toml` says how to have `/2026` instead.

## What's public

Town and country, never anything finer. Flights once they've landed, unless you choose to show the one you're on. Totals for everything else, never the text or names behind them. Songs and films are the exception: the last ones are shown by title. `netlify/functions/now-lib/contract.mjs` lists every field that can leave the server.
