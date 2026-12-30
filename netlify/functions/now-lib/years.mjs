// Which country each day was spent in, worked out from what is actually known.
//
// A day belongs to the country where it ended, in local time. Evidence is a daily
// record from the phone, or a flight's two ends. Days between two pieces of evidence
// are filled only when a flight brackets the stay (landed in X, next left from X) and
// everything in between agrees. Everything else stays unknown.
import airports from './airports.json' with { type: 'json' };
import { centre } from './centre.mjs';
import { DAY, addDays, countryName, dayNumber, daysInYear, localDate } from './util.mjs';

const SEA = 'XZ'; // a day at sea is known, but belongs to no country
const LONGEST_FILL = 90; // days. Longer than this without a record is a guess.

/** -> { 'YYYY-MM-DD': { countryCode, city, source: 'phone' | 'flights' | 'hand', airport?, at? } } */
export function dayMap({ location, flights, days: hand }, today) {
  const flown = [...(flights?.flights ?? [])].sort((a, b) => a.departedAt - b.departedAt);

  // Changing planes on the way somewhere else isn't a visit, unless a night was spent there.
  const layovers = flown.slice(1).flatMap((next, i) => {
    const f = flown[i];
    const passing = f.toCountryCode === next.fromCountryCode && f.fromCountryCode !== f.toCountryCode
      && next.toCountryCode !== f.toCountryCode && next.departedAt - f.landedAt < DAY
      && localDate(f.landedAt, f.toTimezone) === localDate(next.departedAt, next.fromTimezone);
    return passing ? [{ from: f.landedAt, to: next.departedAt, countryCode: f.toCountryCode }] : [];
  });
  const passing = e => layovers.some(l => l.countryCode === e.countryCode && e.at >= l.from && e.at <= l.to);

  const evidence = [
    ...flown.flatMap(f => [
      { at: f.departedAt, countryCode: f.fromCountryCode, city: f.fromCity, airport: f.from, timezone: f.fromTimezone, source: 'flights', end: 'left' },
      { at: f.landedAt, countryCode: f.toCountryCode, city: f.toCity, airport: f.to, timezone: f.toTimezone, source: 'flights', end: 'landed' },
    ]),
    ...Object.values(location?.days ?? {}).map(p => ({ ...p, source: 'phone' })),
  ].filter(e => !passing(e)).sort((a, b) => a.at - b.at);

  const map = {};
  const put = (date, { countryCode, city, source, airport, at }) => { map[date] = { countryCode, city: city ?? '', source, ...(city && { ...(airport && { airport }), ...(at && { at }) }) }; };

  evidence.forEach((e, i) => {
    put(localDate(e.at, e.timezone), { ...e, at: null });
    const next = evidence[i + 1];
    if (!next || next.countryCode !== e.countryCode) return;
    const before = evidence.slice(0, i + 1).findLast(x => x.end);
    const after = evidence.slice(i + 1).find(x => x.end);
    const bracketed = (before?.end === 'landed' && before.countryCode === e.countryCode)
      || (after?.end === 'left' && after.countryCode === e.countryCode);
    const start = localDate(e.at, e.timezone), stop = localDate(next.at, next.timezone);
    if (!bracketed || dayNumber(stop) - dayNumber(start) - 1 > LONGEST_FILL) return;
    // The city is only stated when both sides agree on it.
    for (let d = addDays(start, 1); d < stop; d = addDays(d, 1)) {
      put(d, { countryCode: e.countryCode, city: e.city === next.city ? e.city : '', airport: e.airport ?? next.airport, source: 'flights' });
    }
  });

  for (const r of hand?.ranges ?? []) {
    for (let d = r.from; d <= r.to; d = addDays(d, 1)) put(d, { ...r, source: 'hand' });
  }
  for (const d of Object.keys(map)) if (d > today) delete map[d]; // e.g. flying east over the date line
  return map;
}

export function yearsBlock(map, flights, today, firstYear) {
  const thisYear = +today.slice(0, 4);
  const landed = flights?.flights.map(f => ({ ...f, date: localDate(f.landedAt, f.toTimezone) })) ?? null;
  const out = {};
  for (let y = firstYear; y <= thisYear; y++) {
    const dates = Object.keys(map).filter(d => d.startsWith(`${y}-`)).sort();
    const flown = landed?.filter(f => f.date.startsWith(`${y}-`));
    if (!dates.length && !flown?.length && !(y === thisYear && Object.keys(map).length)) continue;

    const countries = new Map(), timeline = [];
    for (const d of dates) {
      const sea = map[d].countryCode === SEA, countryCode = sea ? null : map[d].countryCode, city = sea ? 'At sea' : map[d].city;
      if (!sea && !countries.has(countryCode)) countries.set(countryCode, { country: countryName(countryCode), countryCode, days: 0, firstDay: d, cities: [] });
      const c = countries.get(countryCode);
      if (c) c.days++;
      if (c && city && !c.cities.includes(city)) c.cities.push(city);
      const run = timeline.at(-1);
      if (run && run.to === addDays(d, -1) && run.countryCode === countryCode && run.city === city) run.to = d;
      else timeline.push({ from: d, to: d, countryCode, city });
    }
    const sum = f => flown.reduce((t, x) => t + (x[f] ?? 0), 0);
    out[y] = {
      daysElapsed: y === thisYear ? dayNumber(today) - dayNumber(`${y}-01-01`) + 1 : daysInYear(y),
      daysInYear: daysInYear(y),
      daysKnown: dates.filter(d => map[d].countryCode !== SEA).length,
      daysAtSea: dates.filter(d => map[d].countryCode === SEA).length,
      countries: [...countries.values()].sort((a, b) => b.days - a.days || (a.firstDay < b.firstDay ? -1 : 1)),
      timeline,
      centre: centre(dates.map(d => [d, map[d]])),
      flights: flown && {
        count: flown.length, distanceKm: Math.round(sum('distanceKm')), hoursInAir: Math.round(sum('durationMin') / 6) / 10,
        airports: new Set(flown.flatMap(f => [f.from, f.to])).size, airlines: new Set(flown.map(f => f.airline).filter(Boolean)).size,
        routes: routes(flown),
      },
    };
  }
  return Object.keys(out).length ? out : null;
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
