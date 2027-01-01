import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { build, handleData, handleIngest } from '../../../netlify/functions/now-lib/app.mjs';
import { CONTRACT, pick } from '../../../netlify/functions/now-lib/contract.mjs';
import { memoryStore, update } from '../../../netlify/functions/now-lib/store.mjs';
import { merge as mergeFilms, readFilms } from '../../../netlify/functions/now-lib/sources/films.mjs';
import { isWholeBlog, readPosts } from '../../../netlify/functions/now-lib/sources/writing.mjs';
import { centre, placeAt } from '../../../netlify/functions/now-lib/centre.mjs';
import { PEAKS } from '../../../netlify/functions/now-lib/peaks.mjs';
import { countWords } from '../../../netlify/functions/now-lib/rss.mjs';
import { gaps, rainyDays } from '../../../netlify/functions/now-lib/sources/past.mjs';

const TOKEN = 'test-token-0123456789-0123456789-0123';
const at = s => Date.parse(s);
const config = { firstYear: 2026 };
const offline = async () => { throw new Error('no network in tests'); };
function site({ env = {}, fetch = offline, config: c = config, seed } = {}) {
  const store = memoryStore(seed), e = { NOW_INGEST_TOKEN: TOKEN, ...env };
  const send = async (body, now, { token = TOKEN, raw } = {}) => {
    const r = await handleIngest(new Request('https://x.test/now/ingest', { method: 'POST', body: raw ?? JSON.stringify(body), headers: token ? { authorization: `Bearer ${token}` } : {} }), { store, now: at(now), env: e });
    return { status: r.status, ...await r.json() };
  };
  return {
    store, send,
    ok: async (body, now) => { const r = await send(body, now); assert.equal(r.status, 200, JSON.stringify(r)); return r.saved; },
    see: now => build({ store, now: at(now), env: e, fetch, config: c }),
  };
}
const ping = (city, countryCode, timezone, when) => ({ location: { city, countryCode, timezone, at: when } });
const places = { LHR: ['London', 'GB', 'Europe/London'], KIX: ['Osaka', 'JP', 'Asia/Tokyo'], DXB: ['Dubai', 'AE', 'Asia/Dubai'], LAX: ['Los Angeles', 'US', 'America/Los_Angeles'], LIS: ['Lisbon', 'PT', 'Europe/Lisbon'] };
const flight = (from, to, departedAt, landedAt, more = {}) => ({
  from, fromCity: places[from][0], fromCountryCode: places[from][1], fromTimezone: places[from][2],
  to, toCity: places[to][0], toCountryCode: places[to][1], toTimezone: places[to][2],
  airline: 'Air Invented', number: 'XX 1', aircraft: 'Kite', distanceKm: 1000, departedAt, landedAt,
  durationMin: (at(landedAt) - at(departedAt)) / 60000, delayMin: 5, ...more,
});
const airborne = (from, to, departedAt, arrivesAt) => { const { landedAt, durationMin, delayMin, ...f } = flight(from, to, departedAt, arrivesAt); return { ...f, arrivesAt }; };

test('nothing connected: every block is null, and it is never sample data', async () => {
  const d = await site().see('2027-01-10T00:00:00Z');
  assert.deepEqual(Object.keys(d).sort(), Object.keys(CONTRACT).sort());
  for (const [k, v] of Object.entries(d)) if (k !== 'updatedAt') assert.equal(v, null, k);
  assert.ok(!('sample' in d));
});

test('auth: no token, a wrong one, or an unset or short secret is refused', async () => {
  const p = ping('Ushuaia', 'AR', 'America/Argentina/Ushuaia', '2027-01-10T00:00:00Z');
  assert.equal((await site().send(p, '2027-01-10T00:00:00Z', { token: null })).status, 401);
  assert.equal((await site().send(p, '2027-01-10T00:00:00Z', { token: TOKEN + 'x' })).status, 401);
  assert.equal((await site({ env: { NOW_INGEST_TOKEN: undefined } }).send(p, '2027-01-10T00:00:00Z', { token: 'undefined' })).status, 401);
  assert.equal((await site({ env: { NOW_INGEST_TOKEN: 'short' } }).send(p, '2027-01-10T00:00:00Z', { token: 'short' })).status, 401);
});

test('input: bad JSON, big bodies, unknown sources and unknown fields are refused', async () => {
  const s = site(), now = '2027-01-10T00:00:00Z';
  assert.equal((await s.send(null, now, { raw: '{' })).status, 400);
  assert.equal((await s.send(null, now, { raw: '[]' })).status, 400);
  assert.equal((await s.send(null, now, { raw: JSON.stringify({ days: 'x'.repeat(600000) }) })).status, 413);
  assert.equal((await s.send({ weather: {} }, now)).status, 400);
  assert.equal((await s.send({ constructor: {} }, now)).status, 400);
  const p = ping('Ushuaia', 'AR', 'America/Argentina/Ushuaia', now);
  p.location.latitude = -54.8;
  assert.match((await s.send(p, now)).errors.location, /unknown field latitude/);
  assert.equal(await s.store.get('location'), null);
  for (const change of [{ countryCode: 'ar' }, { timezone: 'Mars/Base' }, { at: '2027-01-11T00:00:00Z' }, { at: 'yesterday' }, { city: '' }]) {
    assert.equal((await s.send({ location: { ...ping('A', 'AR', 'UTC', now).location, ...change } }, now)).status, 400, JSON.stringify(change));
  }
});

test('one bad source does not stop the others', async () => {
  const s = site(), now = '2027-01-10T00:00:00Z';
  const r = await s.send({ days: [{ from: '2027-01-09', to: '2027-01-09', countryCode: 'BE' }], steps: { nonsense: 1 } }, now);
  assert.equal(r.status, 207);
  assert.equal((await s.see(now)).years[2027].daysKnown, 1);
});

test('days: ten days in, all ten in one place', async () => {
  const s = site();
  for (let d = 1; d <= 10; d++) await s.ok(ping('Kyoto', 'JP', 'Asia/Tokyo', `2027-01-${String(d).padStart(2, '0')}T03:00:00Z`), '2027-01-10T04:00:00Z');
  const { years, location } = await s.see('2027-01-10T05:00:00Z');
  assert.deepEqual(Object.keys(years), ['2027']);
  assert.equal(years[2027].daysElapsed, 10);
  assert.equal(years[2027].daysKnown, 10);
  assert.deepEqual(years[2027].countries, [{ country: 'Japan', countryCode: 'JP', days: 10, firstDay: '2027-01-01', cities: ['Kyoto'] }]);
  assert.equal(years[2027].timeline.length, 1);
  assert.equal(years[2027].flights, null);
  assert.equal(location.since, '2027-01-01');
  assert.equal(location.updatedAt, '2027-01-10');
});

test('days: two countries in one day, late and repeated records, missed days', async () => {
  const s = site(), now = '2027-03-10T12:00:00Z';
  await s.ok(ping('Paris', 'FR', 'Europe/Paris', '2027-03-05T20:00:00Z'), now);
  const late = ping('London', 'GB', 'Europe/London', '2027-03-05T08:00:00Z'); // that morning, sent afterwards
  assert.equal((await s.ok(late, now)).location, 'saved');
  assert.equal((await s.ok(late, now)).location, 'unchanged');
  await s.ok(ping('Paris', 'FR', 'Europe/Paris', '2027-03-08T20:00:00Z'), now);
  assert.equal((await s.ok(ping('Paris', 'FR', 'Europe/Paris', '2027-03-08T20:00:00Z'), now)).location, 'unchanged');
  const y = (await s.see(now)).years[2027];
  assert.equal(y.daysKnown, 2); // the 6th and 7th stay unknown
  assert.deepEqual(y.countries.map(c => [c.countryCode, c.days]), [['FR', 2], ['GB', 1]]); // both, on the 5th
  assert.equal(y.timeline.length, 3);
});

test('days: counted in local time, including over the date line', async () => {
  const s = site(), now = '2027-01-03T12:00:00Z';
  await s.ok(ping('Auckland', 'NZ', 'Pacific/Auckland', '2026-12-31T12:00:00Z'), now); // 1 January there
  assert.deepEqual(Object.keys((await s.see(now)).years), ['2027']);
  // Leaves Osaka on the 2nd, lands in Los Angeles earlier on the same date.
  await s.ok({ flights: { flights: [flight('KIX', 'LAX', '2027-01-02T08:00:00Z', '2027-01-02T18:00:00Z')], current: null } }, now);
  const y = (await s.see(now)).years[2027];
  assert.equal(y.timeline.at(-1).countryCode, 'US');
  assert.deepEqual(y.countries.map(c => [c.countryCode, c.days]).sort(), [['JP', 1], ['NZ', 1], ['US', 1]]);
});

test('year rollover: last year stays finished, the new one appears by itself', async () => {
  const s = site();
  await s.ok(ping('Kyoto', 'JP', 'Asia/Tokyo', '2026-12-30T03:00:00Z'), '2026-12-30T04:00:00Z');
  await s.ok(ping('Kyoto', 'JP', 'Asia/Tokyo', '2026-12-31T03:00:00Z'), '2026-12-31T04:00:00Z');
  assert.deepEqual(Object.keys((await s.see('2026-12-31T14:59:00Z')).years), ['2026']);
  const { years } = await s.see('2026-12-31T15:01:00Z'); // a minute past midnight in Kyoto
  assert.deepEqual([years[2026].daysElapsed, years[2026].daysInYear, years[2026].daysKnown], [365, 365, 2]);
  assert.deepEqual([years[2027].daysElapsed, years[2027].daysKnown], [1, 0]);
  await s.ok(ping('Kyoto', 'JP', 'Asia/Tokyo', '2028-02-29T03:00:00Z'), '2028-02-29T04:00:00Z');
  const leap = (await s.see('2028-02-29T04:00:00Z')).years[2028];
  assert.deepEqual([leap.daysInYear, leap.daysElapsed], [366, 60]);
});

test('days from flights: a stay between two flights is filled, disagreements and long gaps are not', async () => {
  const s = site(), now = '2026-12-30T12:00:00Z';
  await s.ok({ flights: { current: null, flights: [
    flight('LHR', 'LIS', '2026-02-01T09:00:00Z', '2026-02-01T12:00:00Z'),
    flight('LIS', 'LHR', '2026-02-11T09:00:00Z', '2026-02-11T12:00:00Z'), // 10 days, 1 to 10 February
    flight('LIS', 'LHR', '2026-03-11T09:00:00Z', '2026-03-11T12:00:00Z'), // got back to Lisbon some other way
    flight('LHR', 'KIX', '2026-11-11T09:00:00Z', '2026-11-11T22:00:00Z'), // eight months later
  ] } }, now);
  const { years } = await s.see(now), y = years[2026];
  assert.equal(y.countries.find(c => c.countryCode === 'PT').days, 12); // and the days of both flights, twice
  assert.equal(y.countries.find(c => c.countryCode === 'GB').days, 4); // 1 and 11 Feb, 11 Mar, 11 Nov
  assert.equal(y.daysKnown, 14); // 1 to 11 February, 11 March, 11 and 12 November
  assert.equal(y.countries.reduce((n, c) => n + c.days, 0), y.timeline.reduce((n, r) => n + (at(r.to) - at(r.from)) / 864e5 + 1, 0));
  assert.equal(y.flights.count, 4);
});

test('days from flights: changing planes is a visit', async () => {
  const s = site(), now = '2026-12-30T12:00:00Z';
  await s.ok({ flights: { current: null, flights: [
    flight('LHR', 'DXB', '2026-02-01T20:00:00Z', '2026-02-02T03:00:00Z'),
    flight('DXB', 'KIX', '2026-02-02T17:00:00Z', '2026-02-03T02:00:00Z'), // leaves Dubai at 21:00, in the air at midnight
  ] } }, now);
  assert.deepEqual((await s.see(now)).years[2026].countries.map(c => c.countryCode).sort(), ['AE', 'GB', 'JP']);
});

test('days by hand win over everything', async () => {
  const s = site(), now = '2027-01-10T12:00:00Z';
  await s.ok(ping('London', 'GB', 'Europe/London', '2027-01-05T12:00:00Z'), now);
  await s.ok({ days: [{ from: '2027-01-04', to: '2027-01-06', countryCode: 'BE', city: 'Ghent' }] }, now);
  assert.deepEqual((await s.see(now)).years[2027].countries.map(c => [c.countryCode, c.days]), [['BE', 3]]);
  assert.equal((await s.send({ days: [{ from: '2027-01-06', to: '2027-01-04', countryCode: 'BE' }] }, now)).status, 400);
});

test('location goes quiet when the phone does', async () => {
  const s = site();
  await s.ok(ping('Kyoto', 'JP', 'Asia/Tokyo', '2027-01-10T03:00:00Z'), '2027-01-10T04:00:00Z');
  assert.equal((await s.see('2027-01-13T02:00:00Z')).location.city, 'Kyoto');
  assert.equal((await s.see('2027-01-13T04:00:00Z')).location, null);
});

const stepDays = (from, counts) => counts.map((steps, i) => ({ date: new Date(at(from + 'T00:00:00Z') + i * 864e5).toISOString().slice(0, 10), steps }));
test('steps: averages leave out today, and only use known days', async () => {
  const s = site(), now = '2027-01-10T06:00:00Z';
  await s.ok({ steps: { asOf: now, timezone: 'Asia/Tokyo', days: stepDays('2026-12-30', [5000, 6000, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 500]) } }, now);
  const { steps } = await s.see(now);
  assert.equal(steps.today, 500);
  assert.equal(steps.week.days.length, 7);
  assert.deepEqual([steps.week.days[0].date, steps.week.days[6].date], ['2027-01-04', '2027-01-10']);
  assert.equal(steps.week.total, 39500);
  assert.equal(steps.week.dailyAverage, 6500);
  assert.deepEqual(steps.month, { total: 45500, dailyAverage: 5000 });
  assert.deepEqual(steps.year, steps.month);
});

test('steps: no average on the first of the year, no zero before the phone reports, null once stale', async () => {
  const s = site();
  await s.ok({ steps: { asOf: '2026-12-31T03:00:00Z', timezone: 'UTC', days: stepDays('2026-12-30', [5000, 6000]) } }, '2026-12-31T03:00:00Z');
  const { steps } = await s.see('2027-01-01T00:30:00Z');
  assert.equal(steps.today, null);
  assert.deepEqual(steps.year, { total: null, dailyAverage: null });
  assert.equal(steps.week.total, 11000);
  assert.equal((await s.see('2027-01-03T04:00:00Z')).steps, null);
});

test('steps: repeats change nothing, late reports do not overwrite, settled days stay put', async () => {
  const s = site(), send = (asOf, days, more) => s.ok({ steps: { asOf, timezone: 'UTC', days, ...more } }, '2027-01-10T12:00:00Z');
  const stored = async d => (await s.store.get('steps')).value.days[d]?.steps;
  await send('2027-01-05T12:00:00Z', stepDays('2027-01-05', [100]));
  assert.equal((await send('2027-01-05T12:00:00Z', stepDays('2027-01-05', [100]))).steps, 'unchanged');
  await send('2027-01-06T12:00:00Z', stepDays('2027-01-05', [900, 50]));
  await send('2027-01-05T20:00:00Z', stepDays('2027-01-04', [300, 400])); // late: fills the 4th, leaves the 5th
  assert.deepEqual([await stored('2027-01-04'), await stored('2027-01-05')], [300, 900]);
  await send('2027-01-07T12:00:00Z', stepDays('2027-01-05', [950, 70, 10])); // a watch catching up
  await send('2027-01-09T12:00:00Z', stepDays('2027-01-05', [1, 80])); // the 5th is settled, the 6th was not
  assert.deepEqual([await stored('2027-01-05'), await stored('2027-01-06')], [950, 80]);
  await send('2027-01-09T13:00:00Z', stepDays('2027-01-05', [960]), { replace: true });
  assert.equal(await stored('2027-01-05'), 960);
});

test('flights: one that has not landed is refused, and nothing private gets out', async () => {
  const s = site(), now = '2026-12-30T12:00:00Z';
  const future = flight('KIX', 'LHR', '2027-01-20T09:00:00Z', '2027-01-20T22:00:00Z');
  assert.match((await s.send({ flights: { flights: [future], current: null } }, now)).errors.flights, /not landed/);
  assert.equal((await s.send({ flights: { flights: [{ ...flight('LHR', 'KIX', '2026-12-26T09:00:00Z', '2026-12-26T22:00:00Z'), seat: '1A' }], current: null } }, now)).status, 400);
  await s.ok({ flights: { flights: [flight('LHR', 'KIX', '2026-12-26T09:00:00Z', '2026-12-26T22:00:00Z')], current: null } }, now);
  const { flights } = await s.see(now);
  assert.equal(flights.latest.date, '2026-12-27'); // the day it landed, there
  assert.deepEqual(Object.keys(flights.latest).sort(), ['aircraft', 'airline', 'date', 'delayMin', 'distanceKm', 'durationMin', 'from', 'fromCity', 'number', 'to', 'toCity']);
  assert.equal((await s.send({ flights: { flights: [], current: null } }, now)).status, 400);
});

test('in the air: shown only when switched on, only after leaving, and gone on time', async () => {
  const on = { NOW_SHOW_IN_AIR: 'on' }, now = '2027-01-20T12:00:00Z';
  const current = airborne('KIX', 'LHR', '2027-01-20T09:00:00Z', '2027-01-20T22:00:00Z');
  const s = site({ env: on });
  await s.ok({ flights: { flights: [], current } }, now);
  const seen = (await s.see(now)).flights;
  assert.equal(seen.current.arrivesAt, '2027-01-20T22:00:00Z');
  assert.equal(seen.latest, null);
  assert.ok((await s.see('2027-01-20T21:59:59Z')).flights.current);
  assert.equal((await s.see('2027-01-20T22:00:00Z')).flights, null);
  const r = await handleData(new Request('https://x.test/now/data.json'), { store: s.store, now: at('2027-01-20T21:59:30Z'), env: on, fetch: offline, config });
  assert.match(r.headers.get('netlify-cdn-cache-control'), /max-age=30$/); // no cache outlives it

  const off = site();
  await off.ok({ flights: { flights: [], current } }, now);
  assert.equal((await off.store.get('flights')).value.current, null); // not even stored
  assert.equal((await site({ env: on }).send({ flights: { flights: [], current } }, '2027-01-20T08:00:00Z')).status, 400); // not left yet
});

const songs = { at: '2027-01-10T12:00:00Z', playing: { track: 'Clay', artist: 'Made Up Trio', storeId: '11' }, recent: [{ track: 'Fog', artist: 'Nobody Real', playedAt: '2027-01-10T09:00:00Z' }], topArtists: [{ name: 'Made Up Trio', plays: 4 }] };
test('music: now playing fades, songs are kept, links come only from Apple', async () => {
  const asked = [];
  const fetch = async url => { asked.push(String(url)); return Response.json({ results: [{ trackId: 11, artworkUrl100: 'https://is1-ssl.mzstatic.com/a/100x100bb.jpg', trackViewUrl: 'https://evil.test/x' }] }); };
  const s = site({ fetch });
  await s.ok({ music: songs }, '2027-01-10T12:00:00Z');
  let { music } = await s.see('2027-01-10T12:05:00Z');
  assert.deepEqual([music.nowPlaying, music.track, music.album, music.url], [true, 'Clay', '', null]);
  assert.equal(music.artworkUrl, 'https://is1-ssl.mzstatic.com/a/600x600bb.jpg');
  await s.ok({ music: { ...songs, at: '2027-01-10T13:00:00Z', playing: null } }, '2027-01-10T13:00:00Z');
  ({ music } = await s.see('2027-01-10T13:00:00Z'));
  assert.deepEqual([music.nowPlaying, music.recent.map(r => r.track)], [false, ['Clay', 'Fog']]);
  assert.equal(asked.length, 1);
  assert.equal((await s.see('2027-01-18T13:00:01Z')).music, null);
});

const invented = { current: { temperature_2m: 6.4, apparent_temperature: 2.6, weather_code: 61, is_day: 1 }, daily: { temperature_2m_max: [9.2], temperature_2m_min: [1.1], sunrise: ['2027-01-10T04:50'], sunset: ['2027-01-10T22:10'] } };
test('weather: asks by city name, is kept for half an hour, goes when it is old or the city changes', async () => {
  const asked = []; let up = true;
  const fetch = async url => {
    asked.push(String(url));
    if (!up) return new Response('', { status: 500 });
    return Response.json(String(url).includes('geocoding') ? { results: [{ country_code: 'AU', latitude: 1, longitude: 2 }, { country_code: 'AR', latitude: -54.8, longitude: -68.3 }] } : invented);
  };
  const s = site({ fetch });
  await s.ok(ping('Ushuaia', 'AR', 'America/Argentina/Ushuaia', '2027-01-10T12:00:00Z'), '2027-01-10T12:00:00Z');
  const d = await s.see('2027-01-10T12:00:00Z');
  assert.deepEqual(d.weather, { tempC: 6, feelsLikeC: 3, code: 61, summary: 'Light rain', isDay: true, highC: 9, lowC: 1, sunrise: '04:50', sunset: '22:10' });
  assert.ok(!JSON.stringify(d).includes('54.8'));
  await s.see('2027-01-10T12:20:00Z');
  assert.equal(asked.length, 2);
  assert.match(asked[1], /latitude=-54.8/);
  up = false;
  assert.equal((await s.see('2027-01-10T13:00:00Z')).weather.tempC, 6); // keeps the last good reading
  assert.equal((await s.see('2027-01-10T15:00:01Z')).weather, null); // but not for long
  await s.ok(ping('Tolhuin', 'AR', 'America/Argentina/Ushuaia', '2027-01-10T15:05:00Z'), '2027-01-10T15:05:00Z');
  assert.equal((await s.see('2027-01-10T15:05:00Z')).weather, null);
});

const feed = readFileSync(new URL('./letterboxd.xml', import.meta.url), 'utf8');
test('films: diary entries only, with ratings, posters and rewatches as they are', () => {
  const films = readFilms(feed);
  assert.deepEqual(films.map(f => [f.id, f.title, f.watchedOn, f.rating, !!f.posterUrl]), [
    ['105', 'The Last Funicular', '2027-01-08', 4.5, true],
    ['104', 'Salt & Marsh', '2027-01-05', null, false],
    ['102', 'Salt & Marsh', '2026-12-28', 4, false],
  ]);
  assert.equal(films[0].url, 'https://letterboxd.com/invented/film/the-last-funicular/');
});

test('films: review text is never stored or shown, and posters come only from Letterboxd', async () => {
  const s = site({ env: { LETTERBOXD_USERNAME: 'invented', NOW_FILM_POSTERS: 'on' }, fetch: async () => new Response(feed) });
  assert.match(feed, /REVIEWTEXT/);
  const shown = JSON.stringify(await s.see('2027-01-10T12:00:00Z')), stored = JSON.stringify(await s.store.get('films'));
  assert.ok(!/REVIEWTEXT|Nowhere|evil/.test(shown + stored));
  assert.ok(/a\.ltrbxd\.com/.test(shown));
  const elsewhere = feed.replace('https://a.ltrbxd.com', 'https://a.ltrbxd.com.evil.test');
  assert.equal(readFilms(elsewhere)[0].posterUrl, null);
  assert.equal(readFilms(feed.replace('https://a.ltrbxd.com', 'http://a.ltrbxd.com'))[0].posterUrl, null);
});

test('films: stay counted after leaving the feed, go when deleted, survive a failed fetch', async () => {
  let body = feed, status = 200;
  const env = { LETTERBOXD_USERNAME: 'invented' };
  const s = site({ env, fetch: async () => new Response(body, { status }) });
  let films = (await s.see('2027-01-10T12:00:00Z')).films;
  assert.deepEqual([films.recent.length, films.yearCount, films.recent[0].posterUrl], [3, 2, null]);
  status = 403;
  assert.equal((await s.see('2027-01-10T14:00:00Z')).films.recent.length, 3);
  status = 200; body = '<rss></rss>';
  assert.equal((await s.see('2027-01-10T16:00:00Z')).films.recent.length, 3);
  const [head, ...items] = feed.split('<item> ');
  body = head + '<item> ' + items[0]; // only the newest is left in the feed
  assert.deepEqual((await s.see('2027-01-10T18:00:00Z')).films.yearCount, 2);
  const stored = readFilms(feed);
  assert.deepEqual(mergeFilms(stored, [stored[0], stored[2]]).map(f => f.id), ['105', '102']); // 104 was deleted
  assert.equal((await site({ fetch: async () => { throw new Error('should not ask'); } }).see('2027-01-10T12:00:00Z')).films, null);
  const posters = site({ env: { ...env, NOW_FILM_POSTERS: 'on' }, fetch: async () => new Response(feed) });
  assert.match((await posters.see('2027-01-10T12:00:00Z')).films.recent[0].posterUrl, /^https:\/\/a\.ltrbxd\.com\//);
});

test('meetings: totals only, and last month is not passed off as this month', async () => {
  const s = site(), n = { count: 2, hours: 1.5 };
  const m = { at: '2027-01-31T20:00:00Z', timezone: 'UTC', week: n, month: n, year: n };
  assert.equal((await s.send({ meetings: { ...m, titles: ['Secret'] } }, m.at)).status, 400);
  assert.equal((await s.send({ meetings: { ...m, week: { ...n, next: 'x' } } }, m.at)).status, 400);
  await s.ok({ meetings: m }, m.at);
  assert.deepEqual((await s.see(m.at)).meetings, { week: n, month: n, year: n, updatedAt: '2027-01-31' });
  assert.equal((await s.see('2027-02-01T00:10:00Z')).meetings, null);
});

test('the allowlist: extra stored fields never reach the public document', async () => {
  const now = '2027-01-10T12:00:00Z';
  const f = { ...flight('LHR', 'KIX', '2027-01-02T09:00:00Z', '2027-01-02T22:00:00Z'), secret: 'LEAK' };
  const s = site({ env: { WRITING_FEED: 'https://x.test/f', GITHUB_USERNAME: 'x' }, seed: {
    location: { days: { '2027-01-10': { countryCode: 'JP', city: 'Kyoto', timezone: 'Asia/Tokyo', at: at(now) - 1000, latitude: 'LEAK' } } },
    flights: { flights: [{ ...f, departedAt: at(f.departedAt), landedAt: at(f.landedAt), pnr: 'LEAK' }], current: null, upcoming: 'LEAK' },
    writing: { feed: 'https://x.test/f', triedAt: at(now), post: { title: 'Hi', url: 'https://x.test/p', at: 1, publication: 'P', body: 'LEAK' } },
    code: { user: 'x', triedAt: at(now), at: at(now), days: { '2027-01-10': 2 }, repos: ['LEAK'] },
    meetings: { at: at(now), timezone: 'UTC', week: { count: 1, hours: 1, who: 'LEAK' }, month: {}, year: {}, titles: 'LEAK' },
  } });
  const all = JSON.stringify(await s.see(now));
  assert.ok(!/LEAK|latitude|landedAt|departedAt|Timezone|source/.test(all), all);
  assert.ok(all.includes('Kyoto') && all.includes('"publication":"P"') && all.includes('"week":2'));
});

test('routes: one row per direction, only flights that have landed', async () => {
  const s = site({ env: { NOW_SHOW_IN_AIR: 'on' } }), now = '2027-03-01T12:00:00Z';
  await s.ok({ flights: { current: airborne('KIX', 'LHR', '2027-03-01T09:00:00Z', '2027-03-01T22:00:00Z'), flights: [
    flight('LHR', 'KIX', '2026-12-26T09:00:00Z', '2026-12-26T22:00:00Z'),
    flight('LHR', 'LIS', '2027-01-05T09:00:00Z', '2027-01-05T12:00:00Z'), flight('LIS', 'LHR', '2027-01-08T09:00:00Z', '2027-01-08T12:00:00Z'),
    flight('LHR', 'LIS', '2027-02-05T09:00:00Z', '2027-02-05T12:00:00Z'), flight('KIX', 'LAX', '2027-02-10T08:00:00Z', '2027-02-10T18:00:00Z'),
    { ...flight('LHR', 'LIS', '2027-02-12T09:00:00Z', '2027-02-12T12:00:00Z'), to: 'ZZZZ' }, // not in the table
  ] } }, now);
  assert.match((await s.send({ flights: { current: null, flights: [flight('LAX', 'KIX', '2027-04-01T09:00:00Z', '2027-04-01T20:00:00Z')] } }, now)).errors.flights, /not landed/);
  const { years } = await s.see(now);
  assert.deepEqual(years[2027].flights.routes.map(r => [r.from, r.to, r.count, r.lastDate]), [['LHR', 'LIS', 2, '2027-02-05'], ['KIX', 'LAX', 1, '2027-02-10'], ['LIS', 'LHR', 1, '2027-01-08']]);
  assert.deepEqual(years[2027].flights.routes[1], { from: 'KIX', fromCity: 'Osaka', fromLat: 34.43, fromLon: 135.24, to: 'LAX', toCity: 'Los Angeles', toLat: 33.94, toLon: -118.41, count: 1, lastDate: '2027-02-10' });
  assert.equal(years[2026].flights.routes.length, 1);
});

test('writing: the newest post by date, and none of what it says', async () => {
  const rss = `<?xml version="1.0"?><rss><channel><title><![CDATA[An Invented & Blog]]></title><description>BODYTEXT</description>
    <item><title><![CDATA[Older]]></title><description><![CDATA[BODYTEXT]]></description><link>https://blog.example.com/p/older</link><pubDate>Fri, 01 Jan 2027 10:00:00 GMT</pubDate></item>
    <item><title><![CDATA[Newer <item>]]></title><description><![CDATA[BODYTEXT </item>]]></description><link>https://blog.example.com/p/newer</link><pubDate>Tue, 05 Jan 2027 10:00:00 GMT</pubDate><content:encoded><![CDATA[<p>BODYTEXT</p>]]></content:encoded></item>
    <item><title>Odd link</title><link>javascript:alert(1)</link><pubDate>Wed, 06 Jan 2027 10:00:00 GMT</pubDate></item></channel></rss>`;
  let status = 200; const env = { WRITING_FEED: 'https://blog.example.com/feed' };
  const s = site({ env, fetch: async () => new Response(rss, { status }) });
  const want = { title: 'Newer <item>', url: 'https://blog.example.com/p/newer', publishedOn: '2027-01-05', publication: 'An Invented & Blog', words: null }; // one post is only a summary, so there's no total
  assert.deepEqual((await s.see('2027-01-10T12:00:00Z')).writing, want);
  assert.ok(!JSON.stringify(await s.store.get('writing')).includes('BODYTEXT'));
  status = 500;
  assert.deepEqual((await s.see('2027-01-10T14:00:00Z')).writing, want); // keeps the last good one
  assert.equal((await site({ env: { WRITING_FEED: 'http://blog.example.com/feed' } }).see('2027-01-10T12:00:00Z')).writing, null);
  const atom = '<feed><title>Atom</title><entry><title>One</title><link rel="self" href="https://x.test/self"/><link href="https://x.test/one"/><published>2027-01-02T00:00:00Z</published><content type="html">BODYTEXT</content></entry></feed>';
  const read = readPosts(atom);
  assert.deepEqual([read.posts[0].url, read.posts[0].words, read.publication], ['https://x.test/one', 1, 'Atom']);
});

const graph = (days, label = n => `${n || 'No'} contribution${n === 1 ? '' : 's'} on a day.`) => days.map(([d, n], i) =>
  `<td data-ix="${i}" data-date="${d}" id="contribution-day-component-0-${i}" data-level="1" class="x"></td>\n<tool-tip id="t${i}" for="contribution-day-component-0-${i}" class="y">${label(n)}</tool-tip>`).join('\n');
const calendar = fill => Array.from({ length: 368 }, (_, i) => { const d = new Date(at('2027-01-10T00:00:00Z') - (367 - i) * 864e5).toISOString().slice(0, 10); return [d, fill(d)]; });
test('code: counts per day only, with or without a token, and null when the page changes', async () => {
  const days = calendar(d => ({ '2027-01-10': 1, '2027-01-04': 1234, '2027-01-02': 5, '2026-12-31': 7 })[d] ?? 0);
  const env = { GITHUB_USERNAME: 'someone' }, now = '2027-01-10T12:00:00Z';
  const html = `<h2>secret-repo</h2>${graph(days).replaceAll('1234', '1,234')}`;
  const s = site({ env, fetch: async () => new Response(html) });
  const { code } = await s.see(now);
  assert.deepEqual([code.week, code.month, code.year, code.days.length], [1235, 1240, 1240, 7]);
  assert.deepEqual([code.days[0], code.days[6]], [{ date: '2027-01-04', count: 1234 }, { date: '2027-01-10', count: 1 }]);
  assert.ok(!JSON.stringify(await s.store.get('code')).includes('secret'));
  assert.equal((await site({ env, fetch: async () => new Response('<html>All new</html>') }).see(now)).code, null);
  const weeks = [{ contributionDays: days.map(([date, contributionCount]) => ({ date, contributionCount })) }];
  let asked;
  const api = site({ env: { ...env, GITHUB_TOKEN: 'tok' }, fetch: async (url, o) => { asked = [url, o.headers.authorization]; return Response.json({ data: { user: { contributionsCollection: { contributionCalendar: { weeks } } } } }); } });
  assert.deepEqual((await api.see(now)).code, code);
  assert.deepEqual(asked, ['https://api.github.com/graphql', 'Bearer tok']);
});

test('music hours: counted by day since measuring began, and never undone', async () => {
  const s = site(), send = (when, listened) => s.ok({ music: { ...songs, at: when, listened } }, when);
  assert.equal((await (async () => { await s.ok({ music: { ...songs, at: '2026-12-30T01:00:00Z' , recent: [] } }, '2026-12-30T01:00:00Z'); return s.see('2026-12-30T01:00:00Z'); })()).music.hours, null);
  await send('2027-01-10T12:00:00Z', { since: '2026-12-30', days: [{ date: '2026-12-30', minutes: 60 }, { date: '2027-01-02', minutes: 30 }, { date: '2027-01-09', minutes: 90 }] });
  assert.deepEqual((await s.see('2027-01-10T12:00:00Z')).music.hours, { week: 1.5, month: 2, year: 2, since: '2026-12-30' });
  await send('2027-01-10T13:00:00Z', { since: '2027-01-10', days: [{ date: '2027-01-10', minutes: 6 }] }); // reinstalled
  assert.deepEqual((await s.see('2027-01-10T13:00:00Z')).music.hours, { week: 1.6, month: 2.1, year: 2.1, since: '2026-12-30' });
  assert.equal((await s.send({ music: { ...songs, at: '2027-01-10T14:00:00Z', listened: { since: '2027-01-10', days: [{ date: '2027-01-01', minutes: 5 }] } } }, '2027-01-10T14:00:00Z')).status, 400);
});

test('two writes at once: neither is lost', async () => {
  const store = memoryStore();
  await Promise.all([1, 2, 3].map(n => update(store, 'k', async v => { await new Promise(r => setTimeout(r, 5)); return { ...v, [n]: true }; })));
  assert.deepEqual((await store.get('k')).value, { 1: true, 2: true, 3: true });
});

test('someone else’s copy: another config and one source', async () => {
  const s = site({ config: { name: 'Someone', cubes: ['steps', 'music'] } });
  const now = '2029-05-02T12:00:00Z';
  await s.ok({ steps: { asOf: now, timezone: 'America/Lima', days: stepDays('2029-05-01', [4000, 200]) } }, now);
  await s.ok({ films: [{ title: 'Not on this page', watchedOn: '2029-05-01' }] }, now);
  const d = await s.see(now);
  assert.equal(d.steps.month.dailyAverage, 4000);
  for (const k of ['location', 'weather', 'flights', 'music', 'films', 'meetings', 'writing', 'code']) assert.equal(d[k], null, k);
  const y = d.years[2029]; // only the steps in it, with nothing about where
  assert.deepEqual([y.daysElapsed, y.daysKnown, y.countries, y.timeline, y.flights, y.centre], [122, null, [], [], null, null]);
  assert.deepEqual(Object.keys(y.totals).filter(k => y.totals[k]), ['steps']);
});

test('the sample is marked as one and fits the contract', () => {
  for (const name of ['sample', 'sample-flying']) {
    const d = JSON.parse(readFileSync(new URL(`../../../now/data/${name}.json`, import.meta.url)));
    assert.equal(d.sample, true);
    const { sample, ...rest } = d;
    assert.deepEqual(pick(CONTRACT, rest), rest); // every field, all the way down
    assert.deepEqual(Object.keys(d).filter(k => k !== 'sample').sort(), Object.keys(CONTRACT).sort());
    assert.equal(d.steps.week.days.length, 7);
    for (const y of Object.values(d.years)) assert.ok(y.countries.reduce((n, c) => n + c.days, 0) >= y.daysKnown);
  }
});

const count = (key, field, asOf, days, more = {}) => ({ [key]: { asOf, timezone: 'UTC', ...more, days: days.map(([date, n]) => ({ date, [field]: n })) } });

test('claude and dictated: totals from when counting began, that never fall', async () => {
  for (const [key, field, out] of [['claude', 'messages', 'messages'], ['dictated', 'words', 'words']]) {
    const s = site(), since = { since: '2026-12-20' };
    await s.ok(count(key, field, '2027-01-02T12:00:00Z', [['2026-12-20', 5], ['2026-12-30', 7], ['2027-01-02', 3]], since), '2027-01-02T12:00:00Z');
    let b = (await s.see('2027-01-02T13:00:00Z'))[key];
    assert.deepEqual(b, { [out]: { week: 10, month: 3, year: 3 }, since: null }); // it covers all of 2027
    // The log was tidied away and starts again: what was counted stays, today still grows.
    await s.ok(count(key, field, '2027-01-02T20:00:00Z', [['2027-01-02', 1]], { since: '2027-01-02' }), '2027-01-02T20:00:00Z');
    await s.ok(count(key, field, '2027-01-05T12:00:00Z', [['2027-01-02', 99], ['2027-01-05', 4]], { since: '2027-01-02' }), '2027-01-05T12:00:00Z');
    b = (await s.see('2027-01-05T12:00:00Z'))[key];
    assert.deepEqual([b[out].year, b.since], [103, null]);
    assert.equal((await s.store.get(key)).value.since, '2026-12-20');
    assert.equal((await s.see('2027-01-20T12:00:00Z'))[key], null); // a computer that's gone quiet
    const late = site();
    await late.ok(count(key, field, '2027-03-02T12:00:00Z', [['2027-03-02', 2]], { since: '2027-03-01' }), '2027-03-02T12:00:00Z');
    assert.equal((await late.see('2027-03-02T12:00:00Z'))[key].since, '2027-03-01');
  }
});

test('counts: a new month with no report yet is null, not nought', async () => {
  const s = site();
  await s.ok(count('claude', 'messages', '2026-12-31T12:00:00Z', [['2026-12-31', 5]], { since: '2026-12-01' }), '2026-12-31T12:00:00Z');
  assert.deepEqual((await s.see('2027-01-01T12:00:00Z')).claude.messages, { week: 5, month: null, year: null });
});

test('counts: text, titles and links are refused, and nothing odd gets out', async () => {
  const s = site(), now = '2027-01-10T12:00:00Z', at = { asOf: now, timezone: 'UTC' };
  for (const body of [
    { tabs: { at: now, timezone: 'UTC', open: 3, titles: ['LEAK'] } }, { tabs: { at: now, timezone: 'UTC', open: '3 LEAK' } },
    { claude: { ...at, since: '2027-01-01', days: [{ date: '2027-01-02', messages: 1, text: 'LEAK' }] } },
    { claude: { ...at, since: 'https://leak.test', days: [] } }, { claude: { ...at, since: '2027-01-01', days: [{ date: '2027-01-02', messages: 'LEAK' }] } },
    { dictated: { ...at, since: '2027-01-01', app: 'LEAK', days: [] } }, { dictated: { ...at, since: '2027-01-05', days: [{ date: '2027-01-02', words: 1 }] } },
    { climbed: { ...at, days: [{ date: '2027-01-02', floors: 1, place: 'LEAK' }] } }, { writing: { words: 5 } },
  ]) {
    const r = await s.send(body, now);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal(await s.store.get(Object.keys(body)[0]), null);
  }
  const seeded = site({ seed: {
    tabs: { at: Date.parse(now), timezone: 'UTC', open: 3, titles: ['LEAK'] },
    claude: { asOf: Date.parse(now), timezone: 'UTC', since: '2027-01-01', days: { '2027-01-10': { messages: 2, text: 'LEAK' } }, last: 'LEAK' },
  } });
  const all = JSON.stringify(await seeded.see(now));
  assert.ok(!all.includes('LEAK') && all.includes('"open":3') && all.includes('"week":2'));
});

test('tabs: only while it is fresh, and cleared when the organiser stops', async () => {
  const s = site(), send = (open, at) => s.ok({ tabs: { at, timezone: 'Asia/Tokyo', open } }, at);
  await send(143, '2027-01-10T16:00:00Z');
  assert.deepEqual((await s.see('2027-01-10T17:00:00Z')).tabs, { open: 143, updatedAt: '2027-01-11' });
  assert.equal((await s.see('2027-01-10T18:30:00Z')).tabs, null);
  await send(0, '2027-01-10T19:00:00Z');
  assert.equal((await s.see('2027-01-10T19:00:00Z')).tabs.open, 0);
  await send(null, '2027-01-10T19:30:00Z');
  assert.equal((await s.see('2027-01-10T19:30:00Z')).tabs, null);
  await s.ok({ tabs: { at: '2027-01-10T19:10:00Z', timezone: 'UTC', open: 9 } }, '2027-01-10T19:31:00Z'); // an old report, late
  assert.equal((await s.see('2027-01-10T19:31:00Z')).tabs, null);
});

test('climbed: floors become metres, and metres a mountain', async () => {
  const s = site(), now = '2027-02-02T12:00:00Z', see = async () => (await s.see(now)).climbed;
  await s.ok(count('climbed', 'floors', now, [['2026-12-31', 50], ['2027-01-05', 20]]), now);
  assert.deepEqual(await see(), { floors: { month: 0, year: 20 }, metres: { month: 0, year: 60 }, peak: null }); // below the smallest
  await s.ok(count('climbed', 'floors', now, [['2027-01-06', 420], ['2027-02-01', 8]]), now);
  assert.deepEqual(await see(), { floors: { month: 8, year: 448 }, metres: { month: 24, year: 1344 }, peak: { name: 'Ben Nevis', metres: 1345 } });
  await s.ok(count('climbed', 'floors', now, [['2027-01-07', 2900]]), now);
  assert.equal((await see()).peak.name, 'Mount Everest'); // higher than any of them
  assert.ok(PEAKS.every((p, i) => !i || p.metres > PEAKS[i - 1].metres));
});

const stay = (countryCode, city, n, from = '2027-01-01') => Array.from({ length: n }, (_, i) => [new Date(at(from) + i * 864e5).toISOString().slice(0, 10), { countryCode, city }]);
test('centre: weighted by days, right across the date line, null for one city', () => {
  assert.equal(centre(stay('JP', 'Kyoto', 10)), null);
  assert.equal(centre([...stay('JP', 'Kyoto', 10), ...stay('JP', 'Nowhere Invented', 5, '2027-01-11')]), null);
  assert.equal(centre([]), null);
  const line = centre([...stay('FJ', 'Suva', 5), ...stay('WS', 'Apia', 5, '2027-01-06')]); // 178.4 east, 171.8 west
  assert.ok(Math.abs(line.lon) > 175 && line.lat < -15 && line.lat > -17, JSON.stringify(line));
  const north = centre([...stay('US', 'New York', 5), ...stay('GB', 'London', 5, '2027-01-06')]);
  assert.ok(north.lat > 52 && north.lon < -35 && north.lon > -46, JSON.stringify(north)); // along the curve, not the flat map
  const mostly = centre([...stay('US', 'New York', 1), ...stay('GB', 'London', 30, '2027-01-02')]);
  assert.ok(mostly.lon > -5 && mostly.lat > 51);
  assert.deepEqual(centre([...stay('GB', 'London', 31), ...stay('PT', 'Lisbon', 3, '2027-02-01')]).path, [{ month: 1, lat: 51.5, lon: -0.1 }, { month: 2, lat: 38.7, lon: -9.1 }]);
  const small = [['2027-01-01', { countryCode: 'GB', city: 'Nowhere Invented', airport: 'LHR' }], ...stay('PT', 'Lisbon', 1, '2027-01-02')];
  assert.ok(centre(small)); // a small place known from a flight is put at its airport
  assert.deepEqual([placeAt(50, -2), placeAt(48.8, 2.3), placeAt(52.4, 5.6), placeAt(10, 180), placeAt(10, -180)], ['the English Channel', 'France', 'the Netherlands', 'the North Pacific Ocean', 'the North Pacific Ocean']);
});

test('centre: its own cube, with nothing of the days when it is alone', async () => {
  const days = { days: [{ from: '2027-01-01', to: '2027-01-05', countryCode: 'GB', city: 'London' }, { from: '2027-01-06', to: '2027-01-08', countryCode: 'PT', city: 'Lisbon' }] }, now = '2027-01-10T12:00:00Z';
  const see = async cubes => { const s = site({ config: { firstYear: 2027, cubes } }); await s.ok(days, now); return (await s.see(now)).years; };
  assert.equal((await see(['days']))[2027].centre, null);
  assert.ok(!/^import .*centre/m.test(['app', 'years'].map(f => readFileSync(new URL(`../../../netlify/functions/now-lib/${f}.mjs`, import.meta.url), 'utf8')).join('\n'))); // its tables aren't even read
  const alone = (await see(['centre']))[2027];
  assert.ok(alone.centre.lat > 40);
  assert.deepEqual([alone.countries, alone.timeline, alone.flights], [[], [], null]);
  assert.equal(await see(['music']), null);
});

const post = (n, when, body, tag = 'content:encoded') => `<item><title>P${n}</title><link>https://b.test/p/${n}</link><pubDate>${new Date(when).toUTCString()}</pubDate><description>a summary here</description><${tag}><![CDATA[${body}]]></${tag}></item>`;
const words = n => `<p>${'BODYTEXT '.repeat(n)}</p>`;
test('words published: the whole period or nothing, and only numbers are kept', async () => {
  let items, map; const now = '2027-02-10T12:00:00Z';
  const make = seed => site({ seed, env: { WRITING_FEED: 'https://b.test/feed' }, fetch: async url => (String(url).endsWith('sitemap.xml') ? new Response(map ?? '', { status: map ? 200 : 404 }) : new Response(`<rss><channel><title>B</title>${items.join('')}</channel></rss>`)) });
  const three = [post(3, '2027-02-03', words(5)), post(2, '2027-01-20', words(20)), post(1, '2027-01-05', words(100))];
  items = three;
  assert.equal((await make().see(now)).writing.words.year, null); // perhaps there were more before these
  assert.equal((await make().see(now)).writing.words.month, 5);
  map = '<urlset>' + [1, 2, 3].map(n => `<url><loc>https://b.test/p/${n}</loc></url>`).join('') + '<url><loc>https://b.test/about</loc></url></urlset>';
  const s = make();
  assert.deepEqual((await s.see(now)).writing.words, { month: 5, year: 125 }); // the site lists no others
  assert.ok(!JSON.stringify(await s.store.get('writing')).includes('BODYTEXT'));
  items = [post(4, '2027-02-11', words(7)), three[0]]; map = null; // older ones leave the feed: still counted
  assert.deepEqual((await s.see('2027-02-12T12:00:00Z')).writing.words, { month: 12, year: 132 });
  items = [post(9, '2027-03-09', words(1))]; // a gap: something may have come and gone
  assert.equal((await s.see('2027-03-10T12:00:00Z')).writing.words, null);
  items = [...three, post(0, '2026-12-05', words(9))]; map = null; // reaches back past 1 January
  assert.equal((await make().see(now)).writing.words.year, 125);
  items = [three[0], post(2, '2027-01-20', '<p>The start of it</p><a href="https://b.test/p/2">Read more</a>'), post(0, '2026-12-05', words(9))];
  assert.deepEqual((await make().see(now)).writing.words, { month: 5, year: null }); // one post is cut short
  assert.equal(isWholeBlog('<loc>https://b.test/p/1</loc><loc>https://b.test/p/2</loc>', [{ url: 'https://b.test/p/2?utm=x' }]), false);
});

test('words: counted as read, not as marked up', () => {
  assert.equal(countWords('<![CDATA[<h1>Slow trains</h1><p>It<em>al</em>ics &amp; don’t — a well-made <a href="x y z">link</a>.</p><style>a b c</style>]]>'), 7);
  assert.equal(countWords('&lt;p&gt;Two words&lt;/p&gt;'), 2);
  assert.equal(countWords('<p>So it begins […]</p>'), null);
  assert.equal(countWords(''), null);
});

test('days at sea: known, in no country, and not in the centre', async () => {
  const s = site({ config: { firstYear: 2027 } }), now = '2027-01-10T12:00:00Z';
  await s.ok({ days: [
    { from: '2027-01-01', to: '2027-01-03', countryCode: 'NZ', city: 'Auckland' }, { from: '2027-01-04', to: '2027-01-05', countryCode: 'XZ' },
    { from: '2027-01-06', to: '2027-01-07', countryCode: 'CL', city: 'Port Invented', at: [-50.04, -75.02] },
  ] }, now);
  const y = (await s.see(now)).years[2027];
  assert.deepEqual([y.daysKnown, y.daysAtSea, y.countries.map(c => [c.countryCode, c.days])], [5, 2, [['NZ', 3], ['CL', 2]]]);
  assert.deepEqual(y.timeline[1], { from: '2027-01-04', to: '2027-01-05', countryCode: null, city: 'At sea' });
  const ports = [...stay('NZ', 'Auckland', 3), ['2027-01-06', { countryCode: 'CL', city: 'Port Invented', at: [-50, -75] }], ['2027-01-07', { countryCode: 'CL', city: 'Port Invented', at: [-50, -75] }]];
  assert.deepEqual(y.centre, centre(ports));
  assert.ok(y.centre && !JSON.stringify(y).includes('-75'));
  for (const bad of [{ countryCode: 'XZ', city: 'Atlantis' }, { countryCode: 'CL', city: 'X', at: [91, 0] }, { countryCode: 'CL', city: 'X', at: '1,2' }]) {
    assert.equal((await s.send({ days: [{ from: '2027-01-01', to: '2027-01-01', ...bad }] }, now)).status, 400);
  }
});

test('a new release: what an older one stored is fetched again at once, and only once', async () => {
  const now = '2027-01-10T12:00:00Z', env = { WRITING_FEED: 'https://b.test/feed' };
  const old = { feed: env.WRITING_FEED, triedAt: at('2027-01-10T11:58:00Z'), post: { title: 'Old', url: 'https://b.test/p/0', at: at('2027-01-02'), publication: 'B' } };
  const feed = `<rss><channel><title>B</title>${post(1, '2027-01-05', words(100))}${post(0, '2026-12-05', words(9))}</channel></rss>`;
  let asked = 0, down = false;
  const make = (seed, e = env) => site({ seed: { writing: seed }, env: e, fetch: async () => { asked++; return new Response(feed, { status: down ? 403 : 200 }); } });
  const s = make(old);
  assert.deepEqual((await s.see(now)).writing.words, { month: 100, year: 100 }); // two minutes after the last try
  await s.see(now);
  assert.equal(asked, 1);
  // If this fails you've changed what's stored: raise `version` in writing.mjs, then update it here.
  const { v, ...stored } = (await s.store.get('writing')).value;
  assert.deepEqual([v, Object.keys(stored), Object.keys(stored.post), Object.keys(stored.counted)], [2, ['feed', 'triedAt', 'post', 'counted'], ['title', 'url', 'at', 'publication'], ['from', 'posts']]);

  asked = 0; down = true; // refused: the old post stays, there's no made-up count, and it isn't asked again straight away
  const refused = make(old);
  for (let i = 0; i < 3; i++) { const w = (await refused.see(now)).writing; assert.deepEqual([w.title, w.words], ['Old', null]); }
  assert.equal(asked, 1);
  asked = 0;
  assert.equal((await make(old, {}).see(now)).writing, null); // no longer set up: nothing is fetched
  assert.equal(asked, 0);
});

// Rollover. Every number below is made up.
const range = (from, to, field, n) => { const out = []; for (let t = at(from); t <= at(to); t += 864e5) out.push({ date: new Date(t).toISOString().slice(0, 10), [field]: n }); return out; };
const met = (count, hours = count) => ({ count, hours });
const yearEnd = async (s, asOf, timezone = 'Asia/Tokyo') => s.ok({
  steps: { asOf, timezone, replace: true, days: range('2025-12-25', '2026-12-31', 'steps', 100) },
  climbed: { asOf, timezone, replace: true, days: range('2026-01-04', '2026-12-31', 'floors', 2) },
  claude: { asOf, timezone, since: '2026-10-19', days: range('2026-10-19', '2026-11-30', 'messages', 3) },
  dictated: { asOf, timezone, since: '2026-11-23', days: range('2026-11-23', '2026-12-31', 'words', 10) },
  music: { at: asOf, playing: null, recent: [{ track: 'A', artist: 'B', playedAt: asOf }], topArtists: [], listened: { since: '2026-12-01', days: [{ date: '2026-12-05', minutes: 90 }] } },
  meetings: { at: asOf, timezone, week: met(1), month: met(5, 4.5), year: met(50, 41.5) },
  films: [{ title: 'Invented', watchedOn: '2026-03-02' }, { title: 'Made up', watchedOn: '2026-12-30' }],
}, asOf);
const nulls = n => Array(n).fill(null);

test('31 December to 1 January: last year keeps its totals, in any time zone', async () => {
  for (const [zone, before, after] of [
    ['Asia/Tokyo', '2026-12-31T14:50:00Z', '2026-12-31T15:10:00Z'], // ten minutes either side, while it's still 2026 in London
    ['Pacific/Kiritimati', '2026-12-31T09:50:00Z', '2026-12-31T10:10:00Z'],
    ['America/Los_Angeles', '2027-01-01T07:50:00Z', '2027-01-01T08:10:00Z'],
  ]) {
    const s = site(); await yearEnd(s, before, zone); await s.ok(ping('Kyoto', 'JP', zone, before), before);
    const was = (await s.see(before)).years; assert.deepEqual(Object.keys(was), ['2026'], zone);
    const quiet = (await s.see(after)).years; // midnight, and nothing has reported yet
    assert.deepEqual(quiet[2026].totals, was[2026].totals, zone);
    assert.ok(Object.values(quiet[2027].totals).every(x => !x || x.total === 0), zone);
    assert.equal(quiet[2027].totals.steps, null); // no report isn't a zero
    // Then this year's first reports, which know nothing of the last.
    await s.ok({ steps: { asOf: after, timezone: zone, days: [...range('2026-12-24', '2026-12-31', 'steps', 100), { date: '2027-01-01', steps: 7 }] },
      climbed: { asOf: after, timezone: zone, days: [{ date: '2027-01-01', floors: 1 }] },
      meetings: { at: after, timezone: zone, week: met(1), month: met(0), year: met(0) } }, after);
    const { 2026: old, 2027: fresh } = (await s.see(after)).years;
    assert.deepEqual(old.totals, was[2026].totals, zone);
    assert.equal(old.daysElapsed, 365);
    assert.deepEqual([fresh.totals.steps.total, fresh.totals.climbed.total, fresh.totals.meetings.total, fresh.totals.steps.days, fresh.totals.steps.dailyAverage], [7, 3, 0, [7], null]);
    const T = old.totals;
    assert.deepEqual([T.steps.total, T.steps.since, T.steps.until, T.steps.months[1], T.steps.days.length, T.steps.dailyAverage], [36500, null, null, 2800, 365, 100]);
    assert.deepEqual([T.climbed.since, T.climbed.floors, T.climbed.total, T.climbed.months[0]], [null, 724, 2172, 168]); // no stairs until the 4th, but steps go back further
    assert.deepEqual([T.claude.since, T.claude.months.slice(8)], ['2026-10-19', [null, 39, 90, 0]]); // measured in December, and none
    assert.deepEqual(T.music, { total: 1.5, since: '2026-12-01', until: null, months: [...nulls(11), 1.5], estimate: true });
    assert.deepEqual([T.films.total, T.films.since, T.films.months[0]], [2, null, 0]);
    assert.deepEqual([T.meetings.total, T.meetings.hours, T.meetings.months], [50, 41.5, [...nulls(11), 5]]);
  }
});

test('rollover: still there weeks later, when nothing has reported for a while', async () => {
  const s = site(); await yearEnd(s, '2026-12-31T04:00:00Z');
  const d = await s.see('2027-02-20T12:00:00Z');
  for (const k of ['steps', 'climbed', 'claude', 'dictated', 'music', 'meetings']) assert.equal(d[k], null, k);
  assert.equal(d.years[2026].totals.steps.total, 36500);
  assert.equal(d.years[2026].totals.meetings.total, 50);
  assert.deepEqual([d.years[2027].totals.claude, d.years[2027].totals.meetings], [null, null]);
});

test('rollover: a Mac asleep over midnight fills in the end of the year when it wakes', async () => {
  const s = site(), slept = '2026-12-30T09:00:00Z', woke = '2027-01-03T09:00:00Z';
  await s.ok({ claude: { asOf: slept, timezone: 'Asia/Tokyo', since: '2026-10-19', days: range('2026-10-19', '2026-12-30', 'messages', 1) }, meetings: { at: slept, timezone: 'Asia/Tokyo', week: met(1), month: met(4), year: met(40) } }, slept);
  const asleep = (await s.see('2027-01-02T00:00:00Z')).years[2026].totals;
  assert.deepEqual([asleep.claude.until, asleep.meetings.until], ['2026-12-30', '2026-12-30']); // says it stopped short
  const now = { claude: { asOf: woke, timezone: 'Asia/Tokyo', since: '2026-10-19', days: range('2026-10-19', '2027-01-03', 'messages', 1) }, meetings: { at: woke, timezone: 'Asia/Tokyo', week: met(2), month: met(1), year: met(1) } };
  await s.ok(now, woke);
  await s.ok({ meetings: { ...now.meetings, months: [...Array(11)].map((_, i) => ({ month: `2026-${String(i + 1).padStart(2, '0')}`, count: 3, hours: 2.25 })).concat({ month: '2026-12', count: 9, hours: 7.5 }) } }, woke);
  const { 2026: a, 2027: b } = (await s.see(woke)).years;
  assert.deepEqual([a.totals.claude.total, a.totals.claude.until, b.totals.claude.total], [74, null, 3]);
  assert.deepEqual([a.totals.meetings.total, a.totals.meetings.hours, a.totals.meetings.months[11], a.totals.meetings.until], [42, 32.3, 9, null]);
  assert.deepEqual([b.totals.meetings.total, b.totals.meetings.months], [1, [1, ...nulls(11)]]);
});

test('meetings: what an older version stored is kept, and past months never shrink', async () => {
  const state = { at: at('2026-12-31T14:00:00Z'), timezone: 'Asia/Tokyo', week: met(2), month: met(6), year: met(60) };
  const s = site({ seed: { meetings: state } }), now = '2027-01-02T09:00:00Z', p = { at: now, timezone: 'Asia/Tokyo', week: met(2), month: met(1), year: met(1) };
  const total = async () => (await s.see(now)).years[2026].totals.meetings;
  assert.equal((await total()).total, 60); // before anything new arrives
  await s.ok({ meetings: p }, now);
  assert.equal((await total()).total, 60);
  await s.ok({ meetings: { ...p, months: [{ month: '2026-12', count: 0, hours: 0 }] } }, now); // a calendar that has forgotten
  assert.deepEqual([(await total()).total, (await total()).months[11]], [60, 6]);
  for (const bad of [{ month: '2026-13', count: 1, hours: 1 }, { month: '2026-12', count: 1, hours: 1, title: 'SECRET' }, { month: '2026-12-04', count: 1, hours: 1 }]) assert.equal((await s.send({ meetings: { ...p, months: [bad] } }, now)).status, 400);
  assert.deepEqual((await s.send({ meetings: p }, now)).takes, ['meetings.months', 'photos', 'music.account', 'music.months', 'location.country', 'whatsapp', 'emails', 'heart', 'music.year']);
  const late = site(); // an autumn start: the months it has, and since when
  await late.ok({ meetings: { ...p, months: [{ month: '2026-11', count: 2, hours: 1 }, { month: '2026-12', count: 3, hours: 1.25 }] } }, now);
  const t = (await late.see(now)).years[2026].totals.meetings;
  assert.deepEqual([t.total, t.hours, t.since], [5, 2.3, '2026-11-01']);
});

test('a phone first heard from in January still tells the whole of last year, in two pieces', async () => {
  const s = site(), now = '2027-01-09T03:00:00Z', all = range('2025-12-25', '2027-01-09', 'steps', 10);
  assert.ok(all.length <= 400); // by the end of January it no longer fits in one
  const head = { asOf: now, timezone: 'Asia/Tokyo', replace: true };
  await s.ok({ steps: { ...head, days: all.slice(0, 100) } }, now);
  await s.ok({ steps: { ...head, days: all.slice(100) } }, now);
  const { 2026: a, 2027: b } = (await s.see(now)).years;
  assert.deepEqual([a.totals.steps.total, a.totals.steps.since, b.totals.steps.total, b.totals.steps.months], [3650, null, 90, [90, ...nulls(11)]]);
  const short = site(); // the version that only went back to Christmas says so, and isn't passed off as a year
  await short.ok({ steps: { ...head, days: range('2026-12-25', '2027-01-09', 'steps', 10) } }, now);
  const t = (await short.see(now)).years[2026].totals.steps;
  assert.deepEqual([t.total, t.since, t.months], [70, '2026-12-25', [...nulls(11), 70]]);
});

test('code: a year stays whole after GitHub’s graph has moved past it', async () => {
  const env = { GITHUB_USERNAME: 'someone' }, asked = [];
  const page = (from, to, n) => new Response(graph(range(from, to, 'n', n).map(d => [d.date, d.n])));
  let latest = ['2025-12-28', '2026-12-31'];
  const fetch = async url => { asked.push(String(url).split('contributions')[1]); return String(url).includes('?') ? page('2026-01-01', '2026-12-31', 2) : page(...latest, 1); };
  const s = site({ env, fetch });
  assert.equal((await s.see('2026-12-31T12:00:00Z')).years[2026].totals.code.total, 365);
  latest = ['2026-06-07', '2027-06-10'];
  const y = (await s.see('2027-06-10T12:00:00Z')).years;
  assert.deepEqual([y[2026].totals.code.total, y[2026].totals.code.since, y[2027].totals.code.total, y[2027].totals.code.days.length], [365, null, 161, 161]);
  assert.deepEqual(asked, ['', '']); // nothing missing, so the year's own page isn't asked for
  const fresh = await site({ env, fetch }).see('2027-06-10T12:00:00Z'); // first set up in June
  assert.equal(asked.at(-1), '?from=2026-01-01&to=2026-12-31');
  assert.equal(fresh.years[2026].totals.code.months[0], 62);
  const down = await site({ env, fetch: async url => (String(url).includes('?') ? new Response('', { status: 500 }) : fetch(url)) }).see('2027-06-10T12:00:00Z');
  assert.deepEqual([down.years[2026].totals.code.since, down.years[2026].totals.code.months[0]], ['2026-06-07', null]);
});

test('films and words: each year on its own, and since when', async () => {
  const film = (id, d, posted) => `<item><title>F</title><link>https://letterboxd.com/x/film/${id}/</link><guid isPermaLink="false">letterboxd-watch-${id}</guid><pubDate>${new Date(posted).toUTCString()}</pubDate><letterboxd:watchedDate>${d}</letterboxd:watchedDate><letterboxd:filmTitle>Film ${id}</letterboxd:filmTitle><letterboxd:filmYear>1999</letterboxd:filmYear><description>x</description></item>`;
  const feeds = { 'letterboxd.com': `<rss><channel><title>x</title>${film(3, '2027-01-02', '2027-01-02')}${film(2, '2026-12-01', '2026-12-01')}${film(1, '2026-11-20', '2026-11-22')}</channel></rss>`,
    'b.test': `<rss><channel><title>B</title>${post(3, '2027-01-05', words(5))}${post(2, '2026-11-20', words(20))}${post(1, '2026-09-05', words(100))}</channel></rss>` };
  const s = site({ env: { LETTERBOXD_USERNAME: 'x', WRITING_FEED: 'https://b.test/feed' }, fetch: async url => (String(url).endsWith('sitemap.xml') ? new Response('', { status: 404 }) : new Response(feeds[new URL(url).hostname] ?? '', { status: feeds[new URL(url).hostname] ? 200 : 404 })) });
  const { 2026: a, 2027: b } = (await s.see('2027-01-10T12:00:00Z')).years;
  assert.deepEqual(a.totals.films, { total: 2, since: '2026-11-20', until: null, months: [...nulls(10), 1, 1] });
  assert.deepEqual(b.totals.films, { total: 1, since: null, until: null, months: [1, ...nulls(11)] });
  assert.deepEqual(a.totals.writing, { total: 120, since: '2026-09-05', until: null, months: [...nulls(8), 100, 0, 20, 0], posts: 2 }); // there may have been posts before the feed begins
  assert.deepEqual([b.totals.writing.total, b.totals.writing.since, b.totals.writing.posts], [5, null, 1]);
});

test('flights: the year’s flying, landed ones only', async () => {
  const f = (from, fromCity, to, toCity, dep, arr, distanceKm, delayMin, airline = 'Air Invented', aircraft = 'Boeing 787-9') => ({
    from, fromCity, fromCountryCode: 'JP', fromTimezone: 'Asia/Tokyo', to, toCity, toCountryCode: 'JP', toTimezone: 'Asia/Tokyo',
    airline, aircraft, distanceKm, delayMin, departedAt: dep, landedAt: arr, durationMin: 60, number: 'XX 1' });
  const s = site({ env: { NOW_SHOW_IN_AIR: 'on' } }), now = '2027-01-10T12:00:00Z';
  const { landedAt, durationMin, delayMin, ...next } = f('KIX', 'Osaka', 'LHR', 'London', '2027-01-10T10:00:00Z', '2027-01-10T10:00:00Z', 9500, 0);
  await s.ok({ flights: { flights: [
    f('HND', 'Tokyo', 'KIX', 'Osaka', '2026-07-05T01:00:00Z', '2026-07-05T02:00:00Z', 400, 25),
    f('KIX', 'Osaka', 'CTS', 'Sapporo', '2026-07-09T01:00:00Z', '2026-07-09T03:00:00Z', 1100, -10, 'Air Other', null),
    f('CTS', 'Sapporo', 'HND', 'Tokyo', '2026-09-01T01:00:00Z', '2026-09-01T03:00:00Z', 820, null),
    f('HND', 'Tokyo', 'KIX', 'Osaka', '2026-12-31T14:30:00Z', '2026-12-31T15:30:00Z', 400, 5), // over New Year: lands in 2027
  ], current: { ...next, arrivesAt: '2027-01-10T20:00:00Z' } } }, now);
  const { 2026: a, 2027: b } = (await s.see(now)).years, { routes, ...F } = a.flights;
  assert.deepEqual(F, {
    count: 3, distanceKm: 2320, hoursInAir: 3, airports: 3, airlines: 2, since: '2026-07-05', months: [...nulls(6), 2, 0, 1, 0, 0, 0],
    minutesLate: 25, minutesEarly: 10, timed: 2, longHaul: 0,
    longest: { from: 'KIX', fromCity: 'Osaka', to: 'CTS', toCity: 'Sapporo', date: '2026-07-09', distanceKm: 1100, durationMin: 60 },
    topAirline: { name: 'Air Invented', count: 2 }, topAircraft: { name: 'Boeing 787-9', count: 2 },
  });
  assert.deepEqual([b.flights.count, b.flights.since, b.flights.months, b.flights.longest.toCity], [1, null, [1, ...nulls(11)], 'Osaka']);
  assert.ok(!JSON.stringify([a, b]).includes('London')); // the one in the air isn't in any total
});

test('yearly totals: only the cubes shown, and only numbers and dates', async () => {
  const now = '2026-12-31T04:00:00Z', s = site({ config: { firstYear: 2026, cubes: ['steps', 'meetings'] } }); await yearEnd(s, now);
  const y = (await s.see(now)).years[2026];
  assert.deepEqual(Object.keys(y.totals).filter(k => y.totals[k]), ['steps', 'meetings']);
  assert.deepEqual([y.countries, y.timeline, y.flights, y.daysKnown], [[], [], null, null]);
  assert.ok(Object.values(y.totals).every(t => !t || Object.values(t).flat().every(v => v === null || typeof v === 'number' || /^\d{4}-\d\d-\d\d$/.test(v))));
});

// An invented trip: out through a layover to somewhere small, and home the same way.
const cityOf = { GOT: ['Gothenburg', 'SE', 'Europe/Stockholm'], CPH: ['Copenhagen', 'DK', 'Europe/Copenhagen'], YVR: ['Vancouver', 'CA', 'America/Vancouver'], MEX: ['Mexico City', 'MX', 'America/Mexico_City'], SJD: ['San José del Cabo', 'MX', 'America/Mazatlan'] };
const hop = (from, to, departedAt, landedAt) => { Object.assign(places, cityOf); return flight(from, to, departedAt, landedAt); };
const trip = () => [
  hop('GOT', 'CPH', '2026-03-17T09:30:00Z', '2026-03-17T10:10:00Z'), hop('CPH', 'YVR', '2026-05-04T10:00:00Z', '2026-05-04T19:30:00Z'),
  hop('YVR', 'LAX', '2026-05-14T06:30:00Z', '2026-05-14T09:20:00Z'), hop('LAX', 'MEX', '2026-05-15T04:00:00Z', '2026-05-15T07:40:00Z'),
  hop('MEX', 'SJD', '2026-05-15T14:10:00Z', '2026-05-15T16:30:00Z'), hop('SJD', 'MEX', '2026-06-05T17:30:00Z', '2026-06-05T19:50:00Z'),
  hop('MEX', 'LAX', '2026-06-06T03:00:00Z', '2026-06-06T06:56:00Z'), hop('LAX', 'YVR', '2026-06-06T17:00:00Z', '2026-06-06T20:00:00Z'),
];
const datesIn = (y, code) => [...new Set(y.timeline.filter(t => t.countryCode === code).flatMap(t => range(t.from, t.to, 'n', 0).map(d => d.date)))].sort();
test('days: a date counts for every place, layovers and all', async () => {
  const s = site(), now = '2026-12-01T12:00:00Z';
  const cabos = { from: '2026-05-14', to: '2026-06-05', countryCode: 'MX', city: 'Los Cabos', at: [22.9, -109.9] };
  await s.ok({ flights: { current: null, flights: trip() }, days: [cabos] }, now);
  const y = (await s.see(now)).years[2026], days = Object.fromEntries(y.countries.map(c => [c.countryCode, c.days]));
  assert.deepEqual(datesIn(y, 'US'), ['2026-05-14', '2026-06-06']); // landed four minutes before midnight, and off the plane after it
  assert.deepEqual([days.US, days.MX, days.SE], [2, 23, 1]);
  assert.deepEqual([datesIn(y, 'CA').at(9), datesIn(y, 'CA').at(10)], ['2026-05-13', '2026-06-06']);
  assert.deepEqual([datesIn(y, 'SE'), datesIn(y, 'DK')[0]], [['2026-03-17'], '2026-03-17']);
  assert.deepEqual(y.countries.find(c => c.countryCode === 'MX').cities, ['Los Cabos', 'Mexico City']);
  assert.deepEqual(y.timeline.filter(t => t.city === 'Mexico City').map(t => t.from), ['2026-05-15', '2026-06-05']);
  assert.deepEqual(y.timeline.filter(t => t.city === 'Los Cabos').map(t => [t.from, t.to]), [['2026-05-14', '2026-06-05']]);
  assert.ok(!JSON.stringify(await s.see(now)).includes('San José')); // the airport's own town gives way to the place it serves
  assert.ok(Object.values(days).reduce((a, b) => a + b) > y.daysKnown);
  // An earlier landing at Los Angeles, off the plane well before midnight, is both dates.
  const early = trip(); early[6] = hop('MEX', 'LAX', '2026-06-06T00:00:00Z', '2026-06-06T04:00:00Z');
  const s2 = site(); await s2.ok({ flights: { current: null, flights: early }, days: [cabos] }, now);
  assert.deepEqual(datesIn((await s2.see(now)).years[2026], 'US'), ['2026-05-14', '2026-06-05', '2026-06-06']);
  // A day in Malmö: over a range, over a guess between flights, on a flying day, and added with `also`.
  const day = (date, more) => ({ from: date, to: date, countryCode: 'SE', city: 'Malmö', ...more });
  const places26 = async (ranges, d) => { await s.ok({ days: [cabos, ...ranges] }, now); return (await s.see(now)).years[2026].timeline.filter(t => t.from <= d && t.to >= d).map(t => t.city).sort(); };
  assert.deepEqual(await places26([{ from: '2026-01-01', to: '2026-03-10', countryCode: 'DK', city: 'Copenhagen' }, day('2026-02-05')], '2026-02-05'), ['Copenhagen', 'Malmö']);
  assert.deepEqual(await places26([day('2026-03-17')], '2026-03-17'), ['Copenhagen', 'Gothenburg', 'Malmö']);
  assert.deepEqual(await places26([day('2026-04-05')], '2026-04-05'), ['Malmö']);
  assert.deepEqual(await places26([day('2026-04-05', { also: true })], '2026-04-05'), ['Copenhagen', 'Malmö']);
});

test('days: a train past ten towns is not ten visits', async () => {
  const s = site(), now = '2027-02-02T12:00:00Z', go = (city, cc, t) => s.ok(ping(city, cc, 'Europe/Paris', `2027-02-01T${t}:00Z`), now);
  for (const [c, cc, t] of [['Lyon', 'FR', '07:00'], ['Lyon', 'FR', '09:00'], ['Dijon', 'FR', '09:20'], ['Geneva', 'CH', '10:00'], ['Milan', 'IT', '12:00'], ['Milan', 'IT', '12:05']]) await go(c, cc, t);
  const y = (await s.see(now)).years[2027];
  assert.deepEqual(y.timeline.map(t => t.city).sort(), ['Geneva', 'Lyon', 'Milan']);
});

test('photos: add places flights cannot see, give way to the phone and to days by hand, and say nothing else', async () => {
  const s = site(), now = '2026-12-01T12:00:00Z', pic = (date, countryCode, city) => ({ date, countryCode, city });
  await s.ok({ flights: { current: null, flights: trip() }, days: [{ from: '2026-04-20', to: '2026-04-21', countryCode: 'DK', city: 'Copenhagen' }],
    photos: { days: [pic('2026-04-05', 'BE', 'Ghent'), pic('2026-04-07', 'BE', 'Ghent'), pic('2026-04-12', 'DK', 'Odense'), pic('2026-04-20', 'BE', 'Ghent'), pic('2026-02-03', 'IS', null), pic('2026-11-20', 'PT', 'Porto')] } }, now);
  await s.ok(ping('Vancouver', 'CA', 'America/Vancouver', '2026-11-20T20:00:00Z'), now);
  const y = (await s.see(now)).years[2026], on = d => y.timeline.filter(t => t.from <= d && t.to >= d).map(t => t.city);
  assert.deepEqual([on('2026-04-05'), on('2026-04-06'), on('2026-04-07'), on('2026-04-08')], [['Ghent'], ['Ghent'], ['Ghent'], ['Copenhagen']]);
  assert.deepEqual([on('2026-04-12'), on('2026-04-13')], [['Odense'], ['Copenhagen']]);
  assert.deepEqual(on('2026-04-20'), ['Copenhagen']); // by hand
  assert.deepEqual(on('2026-11-20'), ['Vancouver']); // the phone was there: Porto is somebody else's
  assert.deepEqual(datesIn(y, 'IS'), ['2026-02-03']);
  await s.ok({ photos: { days: [pic('2026-04-12', 'DK', 'Aarhus')] } }, now); // each day sent replaces that day
  assert.deepEqual(Object.keys((await s.store.get('photos')).value.days).length, 6);
  await s.ok({ photos: { replace: true, days: [pic('2026-04-12', 'DK', 'Aarhus')] } }, now);
  assert.deepEqual((await s.store.get('photos')).value, { days: { '2026-04-12': [{ countryCode: 'DK', city: 'Aarhus' }] } });
  for (const bad of [{ latitude: 1 }, { time: '10:00' }, { date: '2027-05-01' }, { count: 3 }]) assert.equal((await s.send({ photos: { days: [{ ...pic('2026-04-12', 'DK', 'Aarhus'), ...bad }] } }, now)).status, 400);
});

test('music: the account’s last songs come first, without made-up times', async () => {
  const s = site(), song = (track, more) => ({ track, artist: 'Nobody', ...more }), look = (at, ...tracks) => s.ok({ music: { at, account: tracks.map(t => song(t)) } }, at);
  await s.ok({ music: { at: '2026-12-31T04:00:00Z', recent: [song('Old One', { playedAt: '2026-12-27T10:00:00Z' })], topArtists: [{ name: 'Nobody', plays: 3 }], listened: { since: '2026-12-31', days: [] } } }, '2026-12-31T04:00:00Z');
  await look('2026-12-31T05:00:00Z', 'Streamed', 'Before');
  const see = async t => { const m = (await s.see(t)).music; return m.recent.map(r => [r.track, r.playedAt]); };
  assert.deepEqual(await see('2026-12-31T05:01:00Z'), [['Streamed', null], ['Before', null], ['Old One', '2026-12-27T10:00:00Z']]);
  await look('2026-12-31T07:00:00Z', 'Newest', 'Between', 'Streamed', 'Before'); // two more since
  assert.deepEqual((await see('2026-12-31T07:01:00Z')).slice(0, 3), [['Newest', '2026-12-31T07:00:00Z'], ['Between', null], ['Streamed', null]]);
  await look('2027-01-03T07:00:00Z', 'Later', 'Newest'); // three days without looking: when is anyone's guess
  assert.deepEqual((await see('2027-01-03T07:01:00Z')).slice(0, 2), [['Later', null], ['Newest', '2026-12-31T07:00:00Z']]);
  await s.ok({ music: { at: '2027-01-03T08:00:00Z', playing: song('In The Room'), recent: [], topArtists: [] } }, '2027-01-03T08:00:00Z');
  const d = (await s.see('2027-01-03T08:01:00Z')).music;
  assert.deepEqual([d.nowPlaying, d.track, d.recent[1].track], [true, 'In The Room', 'Later']);
  assert.equal((await s.see('2027-01-20T08:01:00Z')).music, null);
});

test('places: never finer than a town, whatever a phone calls it', async () => {
  const { town } = await import('../../../netlify/functions/now-lib/towns.mjs');
  assert.equal(town('GB', 'Camden, London'), 'London');
  assert.equal(town('GB', 'City of Westminster'), 'London');
  assert.equal(town('GB', 'Margate, Thanet'), 'Margate');
  assert.equal(town('GB', 'Clovelly, Torridge'), '');
  assert.equal(town('FR', 'Paris'), 'Paris');
  const { default: photos } = await import('../../../netlify/functions/now-lib/sources/photos.mjs');
  const old = { days: { '2026-01-01': [{ countryCode: 'GB', city: 'Camden, London' }, { countryCode: 'GB', city: 'Hackney, London' }] } };
  const kept = photos.accept({ days: [{ date: '2026-01-02', countryCode: 'GB', city: 'Hackney, London' }] }, old, { now: Date.parse('2026-02-01T00:00:00Z') });
  assert.deepEqual(kept.days, { '2026-01-01': [{ countryCode: 'GB', city: 'London' }], '2026-01-02': [{ countryCode: 'GB', city: 'London' }] });
  const { dayMap } = await import('../../../netlify/functions/now-lib/years.mjs');
  assert.deepEqual([...new Set(Object.values(dayMap({ photos: old }, '2026-02-01')).flat().map(p => p.city))], ['London']);
});

test('places: the phone’s own days too, stored before or sent now', async () => {
  const s = site(), now = '2027-01-10T12:00:00Z', at = Date.parse(now), p = (city, from, to) => ({ countryCode: 'GB', city, timezone: 'Europe/London', from: at - from, to: at - to });
  await s.store.set('location', { days: { '2027-01-09': { countryCode: 'GB', city: 'Hackney, London', timezone: 'Europe/London', at: at - 864e5, places: [p('Camden, London', 11e7, 10e7), p('Hackney, London', 9e7, 864e5), p('Clovelly, Torridge', 12e7, 115e6)] } } });
  const before = await s.see(now); // nothing has been sent since the old names were stored
  assert.equal(before.location.city, 'London');
  assert.ok(!/Hackney|Camden|Clovelly|Torridge/.test(JSON.stringify(before)));
  await s.ok(ping('Clovelly, Torridge', 'GB', 'Europe/London', now), now);
  assert.ok(!/Hackney|Camden|Clovelly|Torridge/.test(JSON.stringify((await s.store.get('location')).value))); // and the next send cleans what's stored
  const { location, weather, years } = await s.see(now);
  assert.deepEqual([location.city, location.country, location.since, weather], [null, 'United Kingdom', null, null]);
  assert.deepEqual([years[2027].countries[0].days, years[2027].countries[0].cities], [2, ['London']]);
  await s.ok({ location: { countryCode: 'PT', timezone: 'Europe/Lisbon', at: '2027-01-11T12:00:00Z' } }, '2027-01-11T12:00:00Z'); // a country alone
  assert.equal((await s.see('2027-01-11T12:00:00Z')).location.country, 'Portugal');
});

test('flights: long haul is more than 4,000 km', async () => {
  const s = site(), f = (d, distanceKm) => ({ from: 'AAA', fromCity: 'Alpha', fromCountryCode: 'JP', fromTimezone: 'Asia/Tokyo', to: 'BBB', toCity: 'Beta', toCountryCode: 'JP', toTimezone: 'Asia/Tokyo',
    airline: 'Air Invented', aircraft: null, distanceKm, delayMin: 0, departedAt: `${d}T01:00:00Z`, landedAt: `${d}T02:00:00Z`, durationMin: 60, number: 'XX 1' });
  await s.ok({ flights: { flights: [f('2026-02-01', 3999), f('2026-02-02', 4000), f('2026-02-03', 4001), f('2026-02-04', 9500)], current: null } }, '2027-01-10T12:00:00Z');
  const { years } = await s.see('2027-01-10T12:00:00Z');
  assert.deepEqual([years[2026].flights.longHaul, years[2027]?.flights.longHaul ?? 0], [2, 0]);
});

test('music hours: whole months from Apple’s record replace the phone’s estimate', async () => {
  const s = site(), now = '2027-01-10T12:00:00Z', T = async (y = 2026, t = now) => (await s.see(t)).years?.[y]?.totals.music ?? null;
  const record = list => ({ music: { months: list.map(([month, hours]) => ({ month, hours })) } });
  await s.ok({ music: { ...songs, at: now, listened: { since: '2026-12-29', days: [{ date: '2026-12-30', minutes: 90 }, { date: '2027-01-02', minutes: 150 }] } } }, now);
  assert.equal(await T(), null); // three days isn't a year
  assert.deepEqual(await T(2027), { total: 2.5, since: null, until: null, months: [2.5, ...nulls(11)], estimate: true });
  await s.ok(record([['2026-03', 20.25], ['2026-04', 0], ['2026-11', 10]]), now);
  assert.deepEqual(await T(), { total: 31.8, since: '2026-03-01', until: null, months: [null, null, 20.3, 0, ...nulls(6), 10, 1.5], estimate: true });
  await s.ok(record([...Array(12)].map((_, i) => [`2026-${String(i + 1).padStart(2, '0')}`, 10.5])), now);
  assert.deepEqual(await T(), { total: 126, since: null, until: null, months: Array(12).fill(10.5), estimate: false });
  // The phone's next send leaves the record alone, and a later record puts this year right too.
  await s.ok({ music: { ...songs, at: '2027-02-02T12:00:00Z', listened: { since: '2026-12-29', days: [{ date: '2027-02-01', minutes: 60 }] } } }, '2027-02-02T12:00:00Z');
  await s.ok(record([['2027-01', 30]]), '2027-02-02T12:00:00Z');
  assert.equal((await T(2026, '2027-02-02T12:00:00Z')).total, 126);
  assert.deepEqual([(await T(2027, '2027-02-02T12:00:00Z')).total, (await s.see('2027-02-02T12:00:00Z')).music.hours.year], [31, 31]);
  assert.equal((await s.send(record([['2027-09', 1]]), now)).status, 400);
  assert.equal((await s.send({ music: { months: [{ month: '2026-01', hours: 1, song: 'x' }] } }, now)).status, 400);
  // With nothing else ever sent, the record still counts.
  const t = site(); await t.ok(record([['2026-05', 12]]), now);
  assert.deepEqual((await t.see(now)).years[2026].totals.music, { total: 12, since: '2026-05-01', until: '2026-05-31', months: [...nulls(4), 12, ...nulls(7)], estimate: true });
});

test('1 January 2027: last year is whole, and the new one is there with almost nothing in it', async () => {
  const s = site(), before = '2026-12-31T14:50:00Z', after = '2026-12-31T15:01:00Z'; // one minute past midnight in Tokyo
  await yearEnd(s, before); await s.ok(ping('Kyoto', 'JP', 'Asia/Tokyo', before), before);
  const was = (await s.see(before)).years[2026], d = await s.see(after), fresh = d.years[2027];
  assert.deepEqual(Object.keys(d.years), ['2026', '2027']);
  assert.deepEqual(d.years[2026].totals, was.totals);
  assert.deepEqual([fresh.daysElapsed, fresh.daysInYear, fresh.daysKnown, fresh.countries, fresh.timeline], [1, 365, 0, [], []]);
  assert.equal(fresh.totals.music, null); // never 0 hours
  assert.deepEqual(pick(CONTRACT, d), d);
  // Even if places and flights were never sent, or are turned off.
  const t = site({ config: { name: 'Someone', firstYear: 2026, cubes: ['steps'] } });
  await t.ok({ steps: { asOf: before, timezone: 'Asia/Tokyo', replace: true, days: range('2026-01-01', '2026-12-31', 'steps', 100) } }, before);
  const { years } = await t.see(after);
  assert.deepEqual([Object.keys(years), years[2026].totals.steps.total, years[2027].totals.steps, years[2027].countries], [['2026', '2027'], 36500, null, []]);
  assert.equal((await site().see(after)).years, null); // and a site with nothing at all still has nothing
});

test('whatsapp and emails: a year of each, that never falls, and nothing but numbers', async () => {
  const s = site(), asOf = '2026-12-30T12:00:00Z', at = { asOf, timezone: 'UTC', since: '2025-06-01' };
  await s.ok({
    whatsapp: { ...at, days: [{ date: '2025-12-31', sent: 50 }, { date: '2026-02-01', sent: 7 }, { date: '2026-12-30', sent: 5 }] },
    emails: { ...at, sent: [{ date: '2026-02-01', emails: 2 }], received: [{ date: '2025-12-31', emails: 9 }, { date: '2026-12-30', emails: 30 }] },
  }, asOf);
  const see = async now => { const t = (await s.see(now)).years[2026].totals; return [t.whatsapp, t.emails]; };
  const want = [{ sent: 12, since: null }, { sent: 2, received: 30, since: null }];
  assert.deepEqual(await see('2026-12-30T13:00:00Z'), want);
  // The bin is emptied, and messages are deleted: what was counted stays.
  const later = { asOf: '2026-12-30T18:00:00Z', timezone: 'UTC', since: '2026-12-01' };
  await s.ok({ whatsapp: { ...later, days: [{ date: '2026-12-30', sent: 1 }] }, emails: { ...later, sent: [], received: [{ date: '2026-12-30', emails: 3 }] } }, later.asOf);
  assert.deepEqual(await see('2026-12-30T19:00:00Z'), want);
  assert.deepEqual((await s.see('2027-01-20T12:00:00Z')).years[2026].totals.emails, { ...want[1] }); // and once the year is over
  for (const body of [
    { whatsapp: { ...at, days: [{ date: '2026-12-01', sent: 1, chat: 'LEAK' }] } }, { emails: { ...at, sent: [], received: [], subjects: ['LEAK'] } },
    { emails: { ...at, sent: [{ date: '2026-12-01', emails: 1, to: 'LEAK' }], received: [] } }, { emails: { ...at, sent: [] } }, { past: { temps: {} } },
  ]) assert.equal((await s.send(body, asOf)).status, 400, JSON.stringify(body));
  assert.ok(!('whatsapp' in await s.see(asOf)) && !('past' in await s.see(asOf)));
});

test('hottest and coldest day: only finished days, only where you were, looked up once', async () => {
  const asked = []; let blank = null;
  const answer = body => new Response(JSON.stringify(body));
  const fetch = async url => {
    const u = new URL(url), q = Object.fromEntries(u.searchParams); asked.push(u.hostname.split('.')[0]);
    if (u.hostname.startsWith('geocoding')) return answer({ results: q.name === 'Nowhere' ? [] : [{ country_code: 'ZZ' }, { country_code: q.countryCode, latitude: q.name === 'Osaka' ? 34 : 60, longitude: 1 }] });
    if (!u.hostname.startsWith('archive')) throw new Error('not needed');
    const time = range(q.start_date, q.end_date, 'x', 0).map(d => d.date), warm = +q.latitude === 34;
    return answer({ daily: { time, temperature_2m_max: time.map(d => (d === blank ? null : warm ? 31.6 : 2)), temperature_2m_min: time.map(d => (d === '2027-01-03' ? -0.2 : warm ? 20 : -11.5)), rain_sum: time.map(d => ({ '2026-12-30': 1, '2026-12-31': 0.9, '2027-01-01': 12 })[d] ?? 0) } });
  };
  const s = site({ fetch }), now = '2027-01-05T03:00:00Z';
  await s.ok({ days: [{ from: '2026-12-30', to: '2027-01-02', countryCode: 'JP', city: 'Osaka' }, { from: '2027-01-03', to: '2027-01-05', countryCode: 'NO', city: 'Bodo' }, { from: '2027-01-04', to: '2027-01-04', countryCode: 'NO', city: 'Nowhere', also: true }] }, now);
  blank = '2027-01-04'; // not recorded yet
  let y = (await s.see(now)).years;
  assert.deepEqual(y[2026].totals.weather, { hottest: { temp: 32, city: 'Osaka', countryCode: 'JP', date: '2026-12-30' }, coldest: { temp: 20, city: 'Osaka', countryCode: 'JP', date: '2026-12-30' }, rainyDays: 1 });
  assert.equal(y[2027].totals.weather.rainyDays, 1);
  assert.deepEqual(y[2027].totals.weather.coldest, { temp: 0, city: 'Bodo', countryCode: 'NO', date: '2027-01-03' });
  const first = asked.filter(h => h === 'archive-api').length; assert.equal(first, 2);
  await s.see('2027-01-05T04:00:00Z');
  assert.equal(asked.filter(h => h === 'archive-api').length, first); // too soon to ask again
  blank = null;
  y = (await s.see('2027-01-05T10:00:00Z')).years;
  assert.deepEqual(y[2027].totals.weather.coldest, { temp: -11, city: 'Bodo', countryCode: 'NO', date: '2027-01-04' });
  assert.equal(asked.filter(h => h === 'archive-api').length, first + 1);
  await s.see('2027-01-05T20:00:00Z');
  assert.equal(asked.filter(h => h === 'archive-api').length, first + 1); // all known, and today isn't over
  asked.length = 0;
  const off = site({ fetch, config: { firstYear: 2026, cubes: ['countries'] } });
  await off.ok({ days: [{ from: '2026-12-30', to: '2027-01-02', countryCode: 'JP', city: 'Osaka' }] }, now);
  assert.equal((await off.see(now)).years[2027].totals.weather, null);
  assert.equal(asked.length, 0); // weather is switched off, so nothing is looked up
});

test('rainy days: never half a count, and rain is added to what an older version stored', () => {
  const days = { '2026-06-01': [{ city: 'Osaka', countryCode: 'JP' }], '2026-06-02': [{ city: 'Osaka', countryCode: 'JP' }, { city: 'Nowhere', countryCode: 'NO' }] };
  const state = (...temps) => ({ places: { 'JP|Osaka': { found: true }, 'NO|Nowhere': { found: false, at: 5 } }, temps: { 'JP|Osaka': Object.fromEntries(temps) } });
  const old = state(['2026-06-01', [20, 10]], ['2026-06-02', [20, 10, 4]]), full = state(['2026-06-01', [20, 10, 2]], ['2026-06-02', [20, 10, 4]]);
  const ctx = { today: '2026-12-31', now: 10 };
  old.tried = { 'JP|Osaka|2026-06-01': 9 }; // asked a moment ago, before rain was wanted
  assert.deepEqual(gaps(days, old, ctx).map(g => [g.key, g.from, g.to]), [['JP|Osaka', '2026-06-01', '2026-06-01']]);
  assert.deepEqual([rainyDays(old, days, 2026, ctx.today), rainyDays(full, days, 2026, ctx.today), rainyDays(null, {}, 2026, ctx.today)], [null, 2, null]);
  assert.equal(rainyDays(old, days, 2026, '2026-06-05'), 1); // the newest days may not be recorded yet
});

test('heart rate: the latest only while it is recent, and the year’s highest', async () => {
  const s = site(), now = '2027-01-05T12:00:00Z', send = (at, latest, peaks) => s.ok({ heart: { at, latest, peaks } }, at);
  await send(now, { at: '2027-01-05T11:50:00Z', bpm: 71 }, [{ year: 2026, bpm: 188 }, { year: 2027, bpm: 150 }]);
  const see = async t => { const d = await s.see(t); return [d.heart, d.years[2026].totals.heart, d.years[2027].totals.heart]; };
  assert.deepEqual(await see(now), [{ now: 71 }, { peak: 188 }, { peak: 150 }]);
  assert.deepEqual((await see('2027-01-05T15:00:00Z'))[0], null); // the watch is off
  await send('2027-01-06T12:00:00Z', null, [{ year: 2027, bpm: 161 }]); // last year's isn't sent again, and stays
  assert.deepEqual(await see('2027-01-06T12:00:00Z'), [null, { peak: 188 }, { peak: 161 }]);
  for (const heart of [{ at: now, peaks: [], days: [] }, { at: now, latest: { at: now, bpm: 400 }, peaks: [] }, { at: now, peaks: [{ year: 2027, bpm: 150, date: '2027-01-02' }] }, { at: now, peaks: [{ year: 2029, bpm: 150 }] }, []])
    assert.equal((await s.send({ heart }, now)).status, 400, JSON.stringify(heart));
  const off = site({ config: { firstYear: 2026, cubes: ['steps'] } });
  await off.ok({ heart: { at: now, latest: { at: now, bpm: 71 }, peaks: [{ year: 2027, bpm: 150 }] } }, now);
  assert.ok(!JSON.stringify(await off.see(now)).includes('150'));
});

test('most played: this year’s only, kept beside the rest of the music', async () => {
  const s = site(), at = '2026-12-31T12:00:00Z', later = '2027-01-10T13:00:00Z';
  const most = (year, track, plays) => ({ year, song: { track, artist: 'Nobody', plays }, artists: [{ name: 'Nobody', plays }] });
  await s.ok({ music: { ...songs, at, recent: [] } }, at);
  assert.deepEqual([(await s.see(at)).music.topSong, (await s.see(at)).music.topArtists], [null, []]); // the phone's all-time artists aren't shown
  await s.ok({ music: { at, year: most(2026, 'Kiln', 40) } }, at);
  assert.deepEqual((await s.see(at)).music.topSong, { track: 'Kiln', artist: 'Nobody', plays: 40 });
  await s.ok({ music: { ...songs, at: later } }, later);
  assert.equal((await s.see(later)).music.topSong, null); // last year's isn't this year's
  await s.ok({ music: { at: later, year: most(2027, 'Glaze', 2) } }, later);
  const { topSong, topArtists } = (await s.see(later)).music;
  assert.deepEqual([topSong, topArtists], [{ track: 'Glaze', artist: 'Nobody', plays: 2 }, [{ name: 'Nobody', plays: 2 }]]);
  for (const year of [most(2029, 'Kiln', 4), { ...most(2027, 'Kiln', 4), album: 'x' }, { year: 2027, song: null }])
    assert.equal((await s.send({ music: { at: later, year } }, later)).status, 400);
});
