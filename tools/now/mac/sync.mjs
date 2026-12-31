// Sends landed flights, and totals for meetings, tabs, dictation and Claude messages, from this Mac to your /now page.
//   node tools/now/mac/sync.mjs --dry-run   shows counts, sends nothing
// Settings: ~/.config/now/sync.json, for example
//   { "url": "https://example.com/now/ingest", "flighty": true, "granolaEmail": "", "tabOrganiser": "" }
// Dictation and Claude messages are only looked at when their cube is in now/config.json.
// Secrets are in the Keychain: see the README. NowSync.app passes calendar times in on stdin.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { FLIGHTY, readFlights, sort } from './flighty.mjs';
import { readNotes } from './granola.mjs';
import { covered, totals } from './meetings.mjs';
import { HISTORY, readMessages } from './claude.mjs';
import { INSIGHTS, readWords } from './dictated.mjs';
import { readTabs } from './tabs.mjs';
import { DAY, addDays } from '../../../netlify/functions/now-lib/util.mjs';

const dry = process.argv.includes('--dry-run'), folder = join(homedir(), '.config/now');
const file = name => join(folder, name);
const read = (name, other) => (existsSync(file(name)) ? JSON.parse(readFileSync(file(name), 'utf8')) : other);
const secret = name => {
  try { return execFileSync('/usr/bin/security', ['find-generic-password', '-s', 'now-page', '-a', name, '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; }
};
const settings = read('sync.json', {});
const { firstYear = new Date().getFullYear(), cubes = [] } = JSON.parse(readFileSync(new URL('../../../now/config.json', import.meta.url), 'utf8'));
const now = Date.now(), timezone = Intl.DateTimeFormat().resolvedOptions().timeZone, body = {}, problems = [];
const attempt = async (name, f) => { try { await f(); } catch (e) { problems.push(`${name}: ${e.message}`); } };

if (settings.flighty !== false && existsSync(FLIGHTY)) await attempt('flights', () => {
  const found = sort(readFlights(), now, firstYear);
  if (found.flights.length) body.flights = found;
});

const calendar = process.argv.includes('--calendar') ? covered(JSON.parse(readFileSync(0, 'utf8')), now) : null;
let months = null;
await attempt('meetings', async () => {
  const key = settings.granolaEmail && secret('granola');
  let notes = [];
  if (key) {
    const since = addDays(`${firstYear}-01-01`, -7);
    const kept = await readNotes({ key, email: settings.granolaEmail, since, cache: read('granola.json', {}) });
    if (!dry) { mkdirSync(folder, { recursive: true, mode: 0o700 }); writeFileSync(file('granola.json'), JSON.stringify(kept), { mode: 0o600 }); }
    notes = Object.values(kept);
  }
  if (!calendar && !key) return;
  const { months: found, ...latest } = totals(calendar?.events ?? [], notes, now, timezone, calendar?.from ?? Date.parse(`${firstYear}-01-01`) - 7 * DAY);
  body.meetings = latest;
  months = found;
});

if (cubes.includes('claude') && existsSync(HISTORY)) await attempt('claude', () => { const found = readMessages(now, timezone); if (found) body.claude = found; });
if (cubes.includes('dictated') && existsSync(INSIGHTS)) await attempt('dictated', () => { body.dictated = readWords(timezone); });
if (cubes.includes('tabs') && settings.tabOrganiser) await attempt('tabs', async () => {
  body.tabs = { at: new Date(now).toISOString(), timezone, open: null }; // clears the last number if this fails
  body.tabs.open = await readTabs(settings.tabOrganiser);
});

const days = read('days.json', null); // corrections by hand: [{ "from", "to", "countryCode", "city" }]
if (days) body.days = days;
const films = read('films.json', null); // films by hand: [{ "title", "year", "watchedOn", "rating" }]
if (films) body.films = films;

console.log(`flights: ${body.flights?.flights.length ?? 0}${body.flights?.current ? ' and one in the air' : ''}; meetings: ${body.meetings ? 'totals ready' : 'none'}; tabs: ${body.tabs?.open ?? 'none'}`);
for (const [key, field] of [['claude', 'messages'], ['dictated', 'words']]) if (body[key]) console.log(`${key}: ${body[key].days.reduce((n, d) => n + d[field], 0)} ${field} since ${body[key].since}`);
if (!dry && Object.keys(body).length) await attempt('sending', async () => {
  const token = secret('token');
  if (!settings.url?.startsWith('https://') || !token) throw new Error('add the url to sync.json and the token to the Keychain first');
  setDefaultAutoSelectFamilyAttemptTimeout(5000); // Node's quarter of a second is too short for slow wifi
  const post = body => fetch(settings.url, {
    method: 'POST', body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  });
  const send = async body => {
    let r;
    for (let tries = 1; !r; tries++) try { r = await post(body); } catch (e) { // only totals are sent, so sending twice does no harm
      if (tries === 3) throw new Error(`no connection (${e.cause?.code ?? e.name})`);
      await new Promise(done => setTimeout(done, tries * 5000));
    }
    const answer = await r.json().catch(() => ({}));
    if (r.status !== 200) throw new Error(`the site answered ${r.status} ${JSON.stringify(answer.errors ?? answer.error ?? '')}`);
    return answer;
  };
  const answer = await send(body);
  console.log('sent', JSON.stringify(answer.saved));
  // Earlier months go separately, and only to a site that says it takes them: an older one would refuse the lot.
  if (months?.length && answer.takes?.includes('meetings.months')) {
    await send({ meetings: { ...body.meetings, months } });
    console.log(`sent ${months.length} months of meetings, from ${months[0].month}`);
  }
});
for (const p of problems) console.error(p);
process.exitCode = problems.length ? 1 : 0;
