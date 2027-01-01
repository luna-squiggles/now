// Puts the sources together: one handler to take data in, one to give it out.
//
// A source is { key, accept?, due?, refresh?, block? }:
//   accept(payload, state, ctx)  checks what was sent and returns the new state
//   due(state, ctx), refresh(state, ctx)  fetch from somewhere else, when it's time
//   version  add one when refresh() starts storing something new: what's stored is then fetched
//     again at the next visit, not when its hour is up
//   block(state, ctx)  the public block, or null when there's nothing honest to show
//   year(state, year, ctx)  that year's total, from what's stored: it stays when the block goes quiet
// To leave a source out, delete its line here.
import { allowed } from './auth.mjs';
import { CONTRACT, pick } from './contract.mjs';
import { update } from './store.mjs';
import { Bad, dayNumber, daysInYear, iso, localDate } from './util.mjs';
import { dayMap, yearsBlock } from './years.mjs';
import location, { lastSeen, towns } from './sources/location.mjs';
import days from './sources/days.mjs';
import steps from './sources/steps.mjs';
import photos from './sources/photos.mjs';
import flights, { serving } from './sources/flights.mjs';
import weather from './sources/weather.mjs';
import music from './sources/music.mjs';
import films from './sources/films.mjs';
import meetings from './sources/meetings.mjs';
import writing from './sources/writing.mjs';
import code from './sources/code.mjs';
import tabs from './sources/tabs.mjs';
import climbed from './sources/climbed.mjs';
import dictated from './sources/dictated.mjs';
import claude from './sources/claude.mjs';
import past from './sources/past.mjs';
import heart from './sources/heart.mjs';
import whatsapp from './sources/whatsapp.mjs';
import emails from './sources/emails.mjs';

export const SOURCES = [location, days, photos, steps, flights, weather, music, films, meetings, writing, code, tabs, climbed, dictated, claude, past, whatsapp, emails, heart];
// Newer things this version accepts, so an up-to-date sender never sends them to an older site.
const TAKES = ['meetings.months', 'photos', 'music.account', 'music.months', 'location.country', 'whatsapp', 'emails', 'heart', 'music.top'];
const MAX_BYTES = 512 * 1024;

/** The time zone the page counts days in: wherever the phone last was, else the last landing. */
export function homeZone(states, env) {
  const seen = lastSeen(states.location);
  const flight = states.flights?.flights.reduce((a, b) => (a && a.landedAt > b.landedAt ? a : b), null);
  const last = [seen && { at: seen.at, tz: seen.timezone }, flight && { at: flight.landedAt, tz: flight.toTimezone }]
    .filter(Boolean).sort((a, b) => b.at - a.at)[0];
  return last?.tz ?? states.steps?.timezone ?? env.NOW_TIMEZONE ?? 'UTC';
}

async function readAll(store) {
  return Object.fromEntries(await Promise.all(SOURCES.map(async s => [s.key, (await store.get(s.key))?.value ?? null])));
}

const quietly = async (label, f) => { try { return await f(); } catch (e) { console.error(`now: ${label} failed (${e.name})`); return null; } };

/** Whether to fetch now: when the source says so, or when it's set up but was stored by an older version. */
const needs = (s, state, ctx) => s.due(state, ctx) || !!(s.version && state && state.v !== s.version && s.due(null, ctx));

/** Builds the whole public document. deps: { store, now, env, fetch, config } */
export async function build({ store, now, env, fetch, config }) {
  const states = await readAll(store);
  states.flights = serving(states.flights);
  states.location = towns(states.location);
  const shows = (...cubes) => !config.cubes || cubes.some(c => config.cubes.includes(c)); // a cube left out of config.json is left out of the public data as well
  const today = localDate(now, homeZone(states, env));
  const firstYear = config.firstYear ?? +today.slice(0, 4);
  const ctx = { now, env, fetch, today, firstYear, states };
  ctx.days = dayMap(states, today);
  ctx.location = await quietly('location', () => location.block(states.location, ctx));

  await Promise.all(SOURCES.filter(s => s.refresh && (s !== past || shows('weather'))).map(s => quietly(s.key + ' refresh', async () => {
    if (!needs(s, states[s.key], ctx)) return;
    // Works from what's stored at that moment, so new data arriving meanwhile isn't lost.
    await update(store, s.key, async state => {
      if (!needs(s, state, ctx)) return undefined;
      const next = await s.refresh(state, ctx);
      return states[s.key] = s.version ? { ...next, v: s.version } : next; // marked even if the fetch failed, so a refusal isn't retried on every visit
    });
  })));

  const out = { updatedAt: iso(now) };
  for (const s of SOURCES) if (s.block) out[s.key] = s === location ? ctx.location : await quietly(s.key, () => s.block(states[s.key], ctx));

  out.years = await quietly('years', async () => {
    const centre = shows('centre') ? (await import('./centre.mjs')).centre : null; // its tables are big, so only when it's shown
    return yearsBlock(ctx.days, states.flights, today, firstYear, centre);
  });
  for (const key of ['location', 'weather', 'steps', 'music', 'films', 'meetings', 'writing', 'code', 'tabs', 'climbed', 'dictated', 'claude', 'heart']) if (!shows(key)) out[key] = null;
  if (!shows('countries', 'days', 'flights', 'centre')) out.years = null;
  for (const y of Object.values(out.years ?? {})) {
    if (!shows('countries', 'days', 'flights')) Object.assign(y, { daysKnown: null, daysAtSea: null, countries: [], timeline: [], flights: null });
  }
  for (let y = firstYear; y <= +today.slice(0, 4); y++) {
    const totals = {};
    for (const s of SOURCES) if (s.year && shows(s.key)) totals[s.key] = await quietly(`${s.key} ${y}`, () => s.year(states[s.key], y, ctx));
    // The new year is there from its first minute, with nothing in it yet, once an earlier one is.
    const begun = y === +today.slice(0, 4) && out.years;
    if (!out.years?.[y] && !Object.values(totals).some(Boolean) && !begun) continue;
    const length = daysInYear(y), blank = { daysElapsed: Math.min(length, dayNumber(today) - dayNumber(`${y}-01-01`) + 1), daysInYear: length, countries: [], timeline: [] };
    (out.years ??= {})[y] = { ...blank, ...out.years?.[y], totals };
  }
  if (!shows('flight') && out.flights) out.flights.current = null;
  if (!shows('flight', 'flights')) out.flights = null;
  return pick(CONTRACT, out);
}

const reply = (status, body, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', ...headers },
});

export async function handleData(request, deps) {
  if (!['GET', 'HEAD'].includes(request.method)) return reply(405, { error: 'GET only' }, { allow: 'GET, HEAD' });
  try {
    const data = await build(deps);
    // Kept for two minutes, or until the flight in the air is due, whichever is sooner.
    const flying = data.flights?.current;
    const left = flying ? Math.floor((Date.parse(flying.arrivesAt) - deps.now) / 1000) : Infinity;
    const ttl = Math.max(0, Math.min(120, left));
    return reply(200, data, {
      'cache-control': `public, max-age=${Math.min(60, ttl)}`,
      'netlify-cdn-cache-control': `public, durable, max-age=${ttl}${flying ? '' : ', stale-while-revalidate=600'}`,
    });
  } catch (e) {
    console.error(`now: could not build the page data (${e.name})`);
    return reply(503, { error: 'unavailable' });
  }
}

async function readBody(request) {
  if (Number(request.headers.get('content-length')) > MAX_BYTES) return null;
  const parts = []; let size = 0;
  for await (const chunk of request.body ?? []) {
    if ((size += chunk.length) > MAX_BYTES) return null;
    parts.push(chunk);
  }
  return Buffer.concat(parts).toString('utf8');
}

/** Takes { "<source>": payload, ... }. Each source is checked and saved on its own. */
export async function handleIngest(request, { store, now, env }) {
  if (request.method !== 'POST') return reply(405, { error: 'POST only' }, { allow: 'POST' });
  if (!allowed(request, env.NOW_INGEST_TOKEN)) return reply(401, { error: 'not allowed' });
  const raw = await readBody(request);
  if (raw === null) return reply(413, { error: 'too big' });
  let body;
  try { body = JSON.parse(raw); } catch { return reply(400, { error: 'not JSON' }); }
  if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.keys(body).length) return reply(400, { error: 'expected an object' });

  const today = localDate(now, homeZone(await readAll(store), env));
  const saved = {}, errors = {};
  for (const [key, payload] of Object.entries(body)) {
    const source = SOURCES.find(s => s.key === key && s.accept);
    try {
      if (!source) throw new Bad('unknown source');
      saved[key] = await update(store, key, state => source.accept(payload, state, { now, env, today })) ? 'saved' : 'unchanged';
    } catch (e) {
      if (!(e instanceof Bad)) console.error(`now: saving ${source?.key} failed (${e.name})`);
      errors[key.slice(0, 40)] = e instanceof Bad ? e.message : 'could not save';
    }
  }
  const failed = Object.keys(errors).length;
  return reply(!failed ? 200 : Object.keys(saved).length ? 207 : 400, { saved, takes: TAKES, ...(failed && { errors }) });
}
