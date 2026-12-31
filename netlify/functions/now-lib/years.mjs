// Where each day was spent, worked out from what is actually known.
//
// A date counts for every place you were in on it, in local time: a day that starts in one
// country and ends in another counts for both, and so does changing planes. So the days in
// each country can add up to more than the year.
//
// In order of trust: ranges entered by hand, the phone's own record, places from photos, and
// flights. Each flight puts you at both its ends. The days between are filled in only when a
// flight brackets the stay (landed in X, next left from X) and everything in between agrees.
// Everything else stays unknown.
import airports from './airports.json' with { type: 'json' };
import { monthsOf } from './daily.mjs';
import { plain, town } from './towns.mjs';
import { MINUTE, addDays, countryName, dayNumber, daysInYear, localDate } from './util.mjs';

const SEA = 'XZ'; // a day at sea is known, but belongs to no country
const LONGEST_FILL = 90; // days. Longer than this without a record is a guess.
const TO_THE_DOOR = 15 * MINUTE; // nobody is in a place until the doors open, so landing just before midnight is the next day
const LONG_HAUL = 4000; // km between airports, EUROCONTROL's line between medium and long haul
const STAYED = 30 * MINUTE; // towns seen from a train aren't places you were in

const keyOf = p => `${p.countryCode}|${p.city}`;

/** The places in one day's phone records: where it ended, anywhere it stayed a while, and every country. */
function visited(day) {
  const last = { countryCode: day.countryCode, city: day.city, timezone: day.timezone, at: day.at };
  const out = [last];
  for (const p of day.places ?? []) {
    if (keyOf(p) !== keyOf(last) && (p.to - p.from >= STAYED || !out.some(o => o.countryCode === p.countryCode))) out.push({ ...p, at: p.to });
  }
  return out;
}

/** One entry for each place, keeping whatever says where it is. A country with a named city doesn't need an unnamed one. */
function tidy(list) {
  const out = new Map();
  for (const { countryCode, city, source, airport, at } of list) {
    const p = { countryCode, city: city ?? '', source }, had = out.get(keyOf(p));
    out.set(keyOf(p), { ...p, ...(city && airport && { airport }), ...(city && at && { at }), ...had });
  }
  return [...out.values()].filter(p => p.city || p.countryCode === SEA || ![...out.values()].some(o => o.city && o.countryCode === p.countryCode));
}

/** -> { 'YYYY-MM-DD': [{ countryCode, city, source: 'hand' | 'phone' | 'photos' | 'flights', airport?, at? }] } */
export function dayMap({ location, flights, photos, days: hand }, today) {
  const flown = [...(flights?.flights ?? [])].sort((a, b) => a.departedAt - b.departedAt);
  const ends = flown.flatMap(f => [
    { when: f.departedAt, countryCode: f.fromCountryCode, city: f.fromCity, airport: f.from, timezone: f.fromTimezone, source: 'flights', end: 'left' },
    { when: f.landedAt + TO_THE_DOOR, countryCode: f.toCountryCode, city: f.toCity, airport: f.to, timezone: f.toTimezone, source: 'flights', end: 'landed' },
  ]);
  const seen = Object.values(location?.days ?? {}).flatMap(visited).map(({ at, ...p }) => ({ ...p, when: at, source: 'phone' }));
  const evidence = [...ends, ...seen].sort((a, b) => a.when - b.when).map(e => ({ ...e, date: localDate(e.when, e.timezone) }));
  const known = Object.groupBy(evidence, e => e.date), guess = {};

  evidence.forEach((e, i) => {
    const next = evidence[i + 1];
    if (!next || next.countryCode !== e.countryCode) return;
    const before = evidence.slice(0, i + 1).findLast(x => x.end);
    const after = evidence.slice(i + 1).find(x => x.end);
    const bracketed = (before?.end === 'landed' && before.countryCode === e.countryCode)
      || (after?.end === 'left' && after.countryCode === e.countryCode);
    if (!bracketed || dayNumber(next.date) - dayNumber(e.date) - 1 > LONGEST_FILL) return;
    // The city is only stated when both sides agree on it.
    for (let d = addDays(e.date, 1); d < next.date; d = addDays(d, 1)) {
      guess[d] = { countryCode: e.countryCode, city: e.city === next.city ? e.city : '', airport: e.airport ?? next.airport, source: 'flights' };
    }
  });

  // Photos add places no flight could show. Where the phone has its own record of a day, a photo from
  // another country only counts if you were there around then: otherwise it's probably someone else's.
  const near = (d, code) => [-1, 0, 1].some(n => known[addDays(d, n)]?.some(e => e.countryCode === code));
  // One spelling for each town: the one a flight or a range by hand already uses.
  const spelt = new Map([...ends, ...(hand?.ranges ?? [])].filter(p => p.city).map(p => [`${p.countryCode}|${plain(p.city)}`, p.city]));
  const named = p => { const city = town(p.countryCode, p.city); return { ...p, city: spelt.get(`${p.countryCode}|${plain(city)}`) ?? city }; };
  const pictured = {};
  for (const [d, places] of Object.entries(photos?.days ?? {})) {
    const own = places.filter(p => !known[d]?.some(e => e.source === 'phone') || near(d, p.countryCode));
    if (own.length) pictured[d] = own.map(p => ({ ...named(p), source: 'photos' }));
  }
  // A day or two between photos in one country was spent there, whatever the flights either side suggest.
  const dates = Object.keys(pictured).sort();
  dates.slice(1).forEach((to, i) => {
    const from = dates[i], both = pictured[from].find(p => pictured[to].some(q => q.countryCode === p.countryCode));
    if (!both || dayNumber(to) - dayNumber(from) > 3) return;
    const city = pictured[to].some(q => keyOf(q) === keyOf(both)) ? both.city : '';
    for (let d = addDays(from, 1); d < to; d = addDays(d, 1)) if (guess[d]?.countryCode !== both.countryCode) guess[d] = { ...both, city };
  });

  // By hand: a range settles its days, apart from any landing or departure. With `also` it adds to them.
  const fixed = {}, extra = {};
  for (const { from, to, also, ...p } of hand?.ranges ?? []) {
    for (let d = from; d <= to; d = addDays(d, 1)) ((also ? extra : fixed)[d] ??= []).push({ ...p, source: 'hand', arriving: d === from && from !== to });
  }

  const map = {};
  for (const d of new Set([known, guess, pictured, fixed, extra].flatMap(Object.keys))) {
    if (d > today) continue; // e.g. flying east over the date line
    let list = [...(known[d] ?? []), ...(pictured[d] ?? [])];
    if (!list.length && guess[d]) list = [guess[d]];
    if (fixed[d]) list = [...fixed[d].filter(p => !p.arriving), ...(known[d] ?? []).filter(e => e.end), ...fixed[d].filter(p => p.arriving)];
    map[d] = tidy([...list, ...(extra[d] ?? [])]);
  }
  return map;
}

export function yearsBlock(map, flights, today, firstYear, centre = null) {
  const thisYear = +today.slice(0, 4);
  const landed = flights?.flights.map(f => ({ ...f, date: localDate(f.landedAt, f.toTimezone) })) ?? null;
  const logged = landed?.map(f => f.date).sort()[0]; // the first flight known, in any year
  const out = {};
  for (let y = firstYear; y <= thisYear; y++) {
    const dates = Object.keys(map).filter(d => d.startsWith(`${y}-`)).sort();
    const flown = landed?.filter(f => f.date.startsWith(`${y}-`));
    if (!dates.length && !flown?.length && !(y === thisYear && Object.keys(map).length)) continue;

    const countries = new Map(), timeline = [];
    const stays = new Map(); // the latest stay in each place: two can overlap
    for (const d of dates) for (const p of map[d]) {
      const sea = p.countryCode === SEA, countryCode = sea ? null : p.countryCode, city = sea ? 'At sea' : p.city;
      if (!sea) {
        if (!countries.has(countryCode)) countries.set(countryCode, { country: countryName(countryCode), countryCode, days: 0, firstDay: d, cities: [], last: null });
        const c = countries.get(countryCode);
        if (c.last !== d) c.days++;
        c.last = d;
        if (city && !c.cities.includes(city)) c.cities.push(city);
      }
      const stay = stays.get(keyOf(p));
      if (stay?.to === addDays(d, -1)) stay.to = d;
      else { stays.set(keyOf(p), { from: d, to: d, countryCode, city }); timeline.push(stays.get(keyOf(p))); }
    }
    const sum = f => flown.reduce((t, x) => t + (x[f] ?? 0), 0);
    out[y] = {
      daysElapsed: y === thisYear ? dayNumber(today) - dayNumber(`${y}-01-01`) + 1 : daysInYear(y),
      daysInYear: daysInYear(y),
      daysKnown: dates.filter(d => map[d].some(p => p.countryCode !== SEA)).length,
      daysAtSea: dates.filter(d => map[d].every(p => p.countryCode === SEA)).length,
      countries: [...countries.values()].sort((a, b) => b.days - a.days || (a.firstDay < b.firstDay ? -1 : 1)).map(({ last, ...c }) => c),
      timeline,
      centre: centre && centre(dates.flatMap(d => map[d].map(p => [d, p, 1 / map[d].length]))),
      flights: flown && !(logged > `${y}-12-31`) ? {
        count: flown.length, distanceKm: Math.round(sum('distanceKm')), hoursInAir: Math.round(sum('durationMin') / 6) / 10,
        airports: new Set(flown.flatMap(f => [f.from, f.to])).size, airlines: new Set(flown.map(f => f.airline).filter(Boolean)).size,
        routes: routes(flown), ...best(flown),
        since: logged > `${y}-01-01` ? logged : null,
        months: monthsOf(y).map(m => (`${m}-01` > today || logged?.slice(0, 7) > m ? null : flown.filter(f => f.date.startsWith(m)).length)),
      } : null,
    };
  }
  return Object.keys(out).length ? out : null;
}

/** The long ones, the longest flight, time lost and gained, and the airline and aircraft flown most. */
function best(flown) {
  const timed = flown.filter(f => typeof f.delayMin === 'number'), add = f => timed.reduce((t, x) => t + Math.max(0, f(x.delayMin)), 0);
  const most = field => {
    const km = some => some.reduce((t, f) => t + (f.distanceKm ?? 0), 0);
    const [name, some] = [...Map.groupBy(flown.filter(f => f[field]), f => f[field])].sort(([a, x], [b, y]) => y.length - x.length || km(y) - km(x) || (a < b ? -1 : 1))[0] ?? [];
    return name ? { name, count: some.length } : null;
  };
  return {
    longHaul: flown.filter(f => f.distanceKm > LONG_HAUL).length,
    longest: flown.reduce((a, b) => (a && a.distanceKm >= b.distanceKm ? a : b), null),
    minutesLate: add(n => n), minutesEarly: add(n => -n), timed: timed.length, topAirline: most('airline'), topAircraft: most('aircraft'),
  };
}

/** One row per direction, busiest first. An airport missing from the table is left off the map. */
function routes(flown) {
  const rows = new Map();
  for (const f of flown) {
    const a = airports[f.from], b = airports[f.to], key = `${f.from}>${f.to}`;
    if (!a || !b) continue;
    const row = rows.get(key) ?? { from: f.from, fromCity: f.fromCity, fromLat: a[0], fromLon: a[1], to: f.to, toCity: f.toCity, toLat: b[0], toLon: b[1], count: 0, lastDate: f.date };
    row.count++;
    if (f.date > row.lastDate) row.lastDate = f.date;
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => b.count - a.count || (a.lastDate < b.lastDate ? 1 : -1));
}
