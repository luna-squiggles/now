// The only fields that can ever leave the server. Anything not listed here is dropped.
const s = v => (typeof v === 'string' ? v.slice(0, 300) : null);
const n = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const b = v => v === true;
const link = v => { try { return new URL(v).protocol === 'https:' ? v : null; } catch { return null; } };
const each = (shape, max) => v => (Array.isArray(v) ? v.slice(0, max).map(x => pick(shape, x)) : []);

const landed = { from: s, fromCity: s, to: s, toCity: s, airline: s, number: s, date: s, distanceKm: n, durationMin: n, delayMin: n, aircraft: s };
const track = { track: s, artist: s, album: s, artworkUrl: link, url: link, playedAt: s };
const totals = { total: n, dailyAverage: n };
const met = { count: n, hours: n };

const route = { from: s, fromCity: s, fromLat: n, fromLon: n, to: s, toCity: s, toLat: n, toLon: n, count: n, lastDate: s };

const counts = { week: n, month: n, year: n };
const numbers = max => v => (Array.isArray(v) ? v.slice(0, max).map(n) : null);
const tally = { total: n, since: s, until: s, months: numbers(12) };
const point = { lat: n, lon: n };
const felt = { temp: n, city: s, countryCode: s, date: s };
const year = {
  daysElapsed: n, daysInYear: n, daysKnown: n, daysAtSea: n,
  countries: each({ country: s, countryCode: s, days: n, firstDay: s, cities: v => (Array.isArray(v) ? v.map(s) : []) }, 250),
  timeline: each({ from: s, to: s, countryCode: s, city: s }, 1500),
  centre: { ...point, place: s, path: each({ month: n, ...point }, 12) },
  flights: { count: n, distanceKm: n, hoursInAir: n, airports: n, airlines: n, routes: each(route, 1000),
    since: s, months: numbers(12), minutesLate: n, minutesEarly: n, timed: n, longHaul: n,
    longest: { from: s, fromCity: s, to: s, toCity: s, date: s, distanceKm: n, durationMin: n },
    topAirline: { name: s, count: n }, topAircraft: { name: s, count: n },
  },
  totals: { // one for each cube that counts something: null when nothing was counted that year
    steps: { ...tally, dailyAverage: n, days: numbers(366) },
    climbed: { ...tally, floors: n, peak: { name: s, metres: n } },
    music: { ...tally, estimate: b }, films: tally,
    meetings: { ...tally, hours: n, hoursByMonth: numbers(12) },
    writing: { ...tally, posts: n },
    code: { ...tally, days: numbers(366) },
    dictated: tally, claude: tally,
    whatsapp: { sent: n, since: s }, emails: { sent: n, received: n, since: s },
    weather: { hottest: felt, coldest: felt, rainyDays: n }, heart: { peak: n },
  },
};

export const CONTRACT = {
  updatedAt: s,
  location: { city: s, country: s, countryCode: s, timezone: s, since: s, updatedAt: s },
  weather: { tempC: n, feelsLikeC: n, code: n, summary: s, isDay: b, highC: n, lowC: n, sunrise: s, sunset: s },
  steps: { today: n, asOf: s, week: { ...totals, days: each({ date: s, steps: n }, 7) }, month: totals, year: totals },
  years: v => (v ? Object.fromEntries(Object.entries(v).filter(([k]) => /^\d{4}$/.test(k)).map(([k, y]) => [k, pick(year, y)])) : null),
  flights: {
    current: { from: s, fromCity: s, to: s, toCity: s, airline: s, number: s, departedAt: s, arrivesAt: s, distanceKm: n, aircraft: s },
    latest: landed, recent: each(landed, 5),
  },
  music: { nowPlaying: b, ...track, recent: each(track, 10), topArtists: each({ name: s, plays: n }, 10), topSong: { track: s, artist: s, plays: n }, hours: { week: n, month: n, year: n, since: s } },
  films: { recent: each({ title: s, year: n, watchedOn: s, rating: n, url: link, posterUrl: link }, 10), yearCount: n },
  meetings: { week: met, month: met, year: met, updatedAt: s },
  writing: { title: s, url: link, publishedOn: s, publication: s, words: { month: n, year: n } },
  code: { week: n, month: n, year: n, days: each({ date: s, count: n }, 7) },
  tabs: { open: n, updatedAt: s },
  heart: { now: n },
  climbed: { metres: { month: n, year: n }, floors: { month: n, year: n }, peak: { name: s, metres: n } },
  dictated: { words: counts, since: s },
  claude: { messages: counts, since: s },
};

export function pick(shape, value) {
  if (typeof shape === 'function') return shape(value);
  if (!value || typeof value !== 'object') return null;
  return Object.fromEntries(Object.entries(shape).map(([k, sub]) => [k, pick(sub, value[k])]));
}
