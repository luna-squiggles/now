// Writes now/data/sample.json. Everything here is INVENTED.
// Run: node tools/now/make-sample.mjs
import { writeFileSync } from 'node:fs';
import { nearest } from '../../netlify/functions/now-lib/sources/climbed.mjs';

const air = { // public airport positions
  CPH: ['Copenhagen', 55.618, 12.656], LIS: ['Lisbon', 38.774, -9.134], VIE: ['Vienna', 48.11, 16.57],
  JFK: ['New York', 40.64, -73.779], MEX: ['Mexico City', 19.436, -99.072], BOS: ['Boston', 42.364, -71.005],
  ICN: ['Seoul', 37.469, 126.451], AAR: ['Aarhus', 56.3, 10.619],
};
const names = { DK: 'Denmark', PT: 'Portugal', AT: 'Austria', US: 'United States', MX: 'Mexico', KR: 'South Korea' };
const day = 864e5, d = s => Date.parse(s + 'T00:00:00Z'), iso = n => new Date(n).toISOString().slice(0, 10);
const km = (a, b) => {
  const r = Math.PI / 180, [, p, l] = air[a], [, q, m] = air[b];
  const h = Math.sin((q - p) * r / 2) ** 2 + Math.cos(p * r) * Math.cos(q * r) * Math.sin((m - l) * r / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(h)));
};
const timeline26 = [
  ['2026-01-01', '2026-02-10', 'DK', 'Copenhagen'], ['2026-02-11', '2026-02-19', 'PT', 'Lisbon'],
  ['2026-02-20', '2026-03-05', 'DK', 'Copenhagen'], ['2026-03-06', '2026-03-08', 'DK', 'Aarhus'],
  ['2026-03-09', '2026-04-14', 'DK', 'Copenhagen'], ['2026-04-15', '2026-04-20', 'AT', 'Vienna'],
  ['2026-04-21', '2026-06-02', 'DK', 'Copenhagen'], ['2026-06-03', '2026-07-01', 'US', 'New York'],
  ['2026-07-02', '2026-07-22', 'MX', 'Mexico City'], ['2026-07-27', '2026-09-03', 'DK', 'Copenhagen'], // 23-26 July unknown
  ['2026-09-04', '2026-09-06', 'DK', 'Aarhus'], ['2026-09-07', '2026-11-04', 'DK', 'Copenhagen'],
  ['2026-11-05', '2026-11-11', 'US', 'Boston'], ['2026-11-12', '2026-11-23', 'KR', 'Seoul'],
  ['2026-11-24', '2026-12-17', 'DK', 'Copenhagen'], ['2026-12-18', '2026-12-29', 'KR', 'Seoul'], ['2026-12-30', '2026-12-31', 'KR', 'Busan'],
];
const timeline27 = [['2027-01-01', '2027-01-10', 'KR', 'Busan']];
const flights = [ // from, to, airline, number, landed, minutes, delay, aircraft
  ['CPH', 'LIS', 'TAP Air Portugal', 'TP 9351', '2026-02-11', 222, 8, 'Airbus A321neo'],
  ['LIS', 'CPH', 'TAP Air Portugal', 'TP 9350', '2026-02-20', 208, 0, 'Airbus A321neo'],
  ['CPH', 'AAR', 'SAS', 'SK 9238', '2026-03-06', 44, 11, 'Airbus A320neo'],
  ['AAR', 'CPH', 'SAS', 'SK 9249', '2026-03-09', 41, 4, 'Airbus A320neo'],
  ['CPH', 'VIE', 'Austrian Airlines', 'OS 9302', '2026-04-15', 105, 21, 'Airbus A320neo'],
  ['VIE', 'CPH', 'Austrian Airlines', 'OS 9301', '2026-04-21', 108, -6, 'Airbus A320neo'],
  ['CPH', 'JFK', 'SAS', 'SK 9915', '2026-06-03', 519, 34, 'Airbus A350-900'],
  ['JFK', 'MEX', 'Aeromexico', 'AM 9401', '2026-07-02', 316, 12, 'Boeing 787-8'],
  ['CPH', 'AAR', 'SAS', 'SK 9246', '2026-09-04', 43, 0, 'Airbus A320neo'],
  ['AAR', 'CPH', 'SAS', 'SK 9261', '2026-09-07', 45, 26, 'Airbus A319'],
  ['CPH', 'BOS', 'SAS', 'SK 9927', '2026-11-05', 491, 19, 'Airbus A321LR'],
  ['BOS', 'ICN', 'Korean Air', 'KE 9092', '2026-11-12', 880, 9, 'Boeing 787-9'],
  ['ICN', 'CPH', 'Korean Air', 'KE 9925', '2026-11-24', 795, -12, 'Boeing 787-9'],
  ['CPH', 'ICN', 'Korean Air', 'KE 9926', '2026-12-18', 672, 17, 'Boeing 787-9'],
].map(([from, to, airline, number, date, durationMin, delayMin, aircraft]) => ({
  from, fromCity: air[from][0], to, toCity: air[to][0], airline, number, date,
  distanceKm: km(from, to), durationMin, delayMin, aircraft,
}));
const round = n => Math.round(n * 100) / 100;
const routes = fl => [...Map.groupBy(fl, f => f.from + f.to).values()].map(g => {
  const { from, fromCity, to, toCity } = g[0];
  return {
    from, fromCity, fromLat: round(air[from][1]), fromLon: round(air[from][2]), to, toCity, toLat: round(air[to][1]), toLon: round(air[to][2]),
    count: g.length, lastDate: g.map(f => f.date).sort().at(-1),
  };
}).sort((a, b) => b.count - a.count || (a.lastDate < b.lastDate ? 1 : -1));
const months = (y, elapsed, f) => Array.from({ length: 12 }, (_, i) => { // null for months that haven't come yet
  const m = `${y}-${String(i + 1).padStart(2, '0')}`;
  return d(m + '-01') > d(`${y}-01-01`) + (elapsed - 1) * day ? null : f(m, i);
});
const most = (fl, field) => {
  const [name, some] = [...Map.groupBy(fl, f => f[field])].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1))[0] ?? [];
  return name ? { name, count: some.length } : null;
};
const longest = fl => {
  if (!fl.length) return null;
  const { from, fromCity, to, toCity, date, distanceKm, durationMin } = fl.reduce((a, b) => (b.distanceKm > a.distanceKm ? b : a));
  return { from, fromCity, to, toCity, date, distanceKm, durationMin };
};
const year = (y, elapsed, stays) => {
  // A day of travel counts at both ends, so stays overlap by a date.
  const tl = stays.map(([from, to, ...place], i) => [from, stays[i + 1] && d(stays[i + 1][0]) - d(to) === day ? stays[i + 1][0] : to, ...place]);
  const c = new Map(), dates = new Set(), each = {};
  for (const [from, to, cc, city] of tl) {
    const e = c.get(cc) ?? { country: names[cc], countryCode: cc, days: 0, firstDay: from, cities: [] };
    for (let t = d(from); t <= d(to); t += day) { dates.add(t); (each[cc] ??= new Set()).add(t); } e.days = each[cc].size; if (!e.cities.includes(city)) e.cities.push(city); c.set(cc, e);
  }
  const countries = [...c.values()].sort((a, b) => b.days - a.days);
  const fl = flights.filter(f => f.date.startsWith(y));
  return {
    daysElapsed: elapsed, daysInYear: 365, daysKnown: dates.size, daysAtSea: 0, countries,
    timeline: tl.map(([from, to, countryCode, city]) => ({ from, to, countryCode, city })),
    centre: null,
    flights: {
      count: fl.length, distanceKm: fl.reduce((n, f) => n + f.distanceKm, 0),
      hoursInAir: Math.round(fl.reduce((n, f) => n + f.durationMin, 0) / 6) / 10,
      airports: new Set(fl.flatMap(f => [f.from, f.to])).size, airlines: new Set(fl.map(f => f.airline)).size, routes: routes(fl),
      since: null, months: months(y, elapsed, m => fl.filter(f => f.date.startsWith(m)).length),
      minutesLate: fl.reduce((n, f) => n + Math.max(0, f.delayMin), 0), minutesEarly: fl.reduce((n, f) => n + Math.max(0, -f.delayMin), 0), timed: fl.length, longHaul: fl.filter(f => f.distanceKm > 4000).length,
      longest: longest(fl), topAirline: most(fl, 'airline'), topAircraft: most(fl, 'aircraft'),
    },
    totals: null,
  };
};
const stepDays = [14210, 18904, 9120, 15388, 11642, 20117, 7455, 16230, 12874, 8412]
  .map((steps, i) => ({ date: iso(d('2027-01-01') + i * day), steps }));
// The same made-up numbers every time this runs.
let seed = 7; const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const total = a => a.reduce((n, x) => n + (x ?? 0), 0);
const steps26 = Array.from({ length: 365 }, (_, i) => (i >= 188 && i < 192 ? null : Math.round((3200 + rand() * 11800 + (rand() > 0.9 ? 7000 : 0)) * (1 + 0.18 * Math.sin((i - 80) / 58)))));
const code26 = Array.from({ length: 365 }, (_, i) => (rand() < ([0, 6].includes((i + 4) % 7) ? 0.75 : 0.3) ? 0 : Math.ceil(rand() ** 2 * 14)));
const code27 = [0, 2, 0, 3, 0, 9, 12, 1, 0, 6];
const perMonth = (y, days) => months(y, days.length, m => total(days.filter((_, i) => iso(d(`${y}-01-01`) + i * day).startsWith(m))));
const counted = (list, since = null) => ({ total: Math.round(total(list) * 10) / 10, since, until: null, months: Array.from({ length: 12 }, (_, i) => list[i] ?? null) });
const _ = null;
const totals = {
  2026: {
    steps: { ...counted(perMonth('2026', steps26)), dailyAverage: Math.round(total(steps26) / steps26.filter(x => x !== null).length), days: steps26 },
    climbed: { ...counted([318, 402, 516, 447, 390, 735, 612, 288, 561, 873, 429, 504]), floors: 2025, peak: nearest(6075) },
    music: { ...counted([31.2, 27.5, 35.1, 29.8, 40.6, 33.3, 25.9, 30.4, 28.7, 21.4, 38.7, 44.2]), estimate: false },
    films: counted([3, 2, 0, 4, 1, 2, 5, 3, 2, 1, 4, 6]),
    meetings: { ...counted([14, 19, 23, 17, 21, 9, 12, 8, 26, 22, 18, 7]), hours: 158.6, hoursByMonth: [11.5, 15.2, 18.9, 13.4, 17.1, 7.6, 9.8, 6.2, 21.7, 18.3, 13.8, 5.1] },
    writing: { ...counted([1820, 0, 2140, 960, 0, 3310, 1275, 0, 2480, 1190, 0, 1645]), posts: 9 },
    code: { ...counted(perMonth('2026', code26)), days: code26 },
    dictated: counted([_, _, _, _, _, _, _, _, _, _, 3860, 17240], '2026-11-16'),
    claude: counted([_, _, _, _, _, _, _, _, _, 418, 1562, 1890], '2026-10-05'),
  },
  2027: {
    steps: { ...counted([total(stepDays.map(x => x.steps))]), dailyAverage: _, days: stepDays.map(x => x.steps) },
    climbed: { ...counted([411]), floors: 137, peak: { name: 'Sugarloaf Mountain', metres: 395 } },
    music: { ...counted([15.9]), estimate: true }, films: counted([3]),
    meetings: { ...counted([11]), hours: 8.3, hoursByMonth: [8.3, ...Array(11).fill(_)] },
    writing: { ...counted([1480]), posts: 1 },
    code: { ...counted([total(code27)]), days: code27 },
    dictated: counted([5130]), claude: counted([264]),
  },
};
const sum = a => a.reduce((n, x) => n + x.steps, 0);
const avg = a => Math.round(sum(a.slice(0, -1)) / (a.length - 1)); // leaves out today
const roll = a => ({ total: sum(a), dailyAverage: avg(a) });
const week = stepDays.slice(-7);
const latestFirst = [...flights].reverse();

totals[2027].steps.dailyAverage = avg(stepDays);
const felt = (temp, city, countryCode, date) => ({ temp, city, countryCode, date });
Object.assign(totals[2026], { whatsapp: { sent: 9340, since: null }, emails: { sent: 412, received: 3268, since: null }, weather: { hottest: felt(34, 'New York', 'US', '2026-06-24'), coldest: felt(-9, 'Seoul', 'KR', '2026-12-27'), rainyDays: 117 }, heart: { peak: 184 } });
Object.assign(totals[2027], { whatsapp: { sent: 286, since: null }, emails: { sent: 17, received: 143, since: null }, weather: { hottest: felt(9, 'Busan', 'KR', '2027-01-08'), coldest: felt(-4, 'Busan', 'KR', '2027-01-03'), rainyDays: 3 }, heart: { peak: 158 } });
const years = { 2026: year('2026', 365, timeline26), 2027: year('2027', 10, timeline27) };
for (const y of Object.keys(years)) years[y].totals = totals[y];

const sample = {
  sample: true,
  updatedAt: '2027-01-10T07:30:00Z',
  location: { city: 'Busan', country: 'South Korea', countryCode: 'KR', timezone: 'Asia/Seoul', since: '2026-12-30', updatedAt: '2027-01-10' },
  weather: { tempC: 6, feelsLikeC: 3, code: 61, summary: 'Light rain', isDay: true, highC: 9, lowC: 1, sunrise: '07:33', sunset: '17:31' },
  steps: { today: 8412, asOf: '2027-01-10T07:30:00Z', week: { ...roll(week), days: week }, month: roll(stepDays), year: roll(stepDays) },
  years,
  flights: { current: null, latest: latestFirst[0], recent: latestFirst.slice(0, 5) },
  music: {
    nowPlaying: false, track: 'Paper Lanterns', artist: 'The Invented Band', album: 'Slow Trains', artworkUrl: null, url: 'https://music.apple.com/',
    playedAt: '2027-01-10T06:52:00Z',
    recent: [
      { track: 'Paper Lanterns', artist: 'The Invented Band', album: 'Slow Trains', artworkUrl: null, url: null, playedAt: '2027-01-10T06:52:00Z' },
      { track: 'Second Platform', artist: 'The Invented Band', album: 'Slow Trains', artworkUrl: null, url: null, playedAt: '2027-01-10T06:48:00Z' },
      { track: 'Clay', artist: 'Made Up Trio', album: 'Kiln', artworkUrl: null, url: null, playedAt: '2027-01-10T06:43:00Z' },
      { track: 'Duck Egg', artist: 'Nobody Real', album: 'Fog', artworkUrl: null, url: null, playedAt: '2027-01-10T06:39:00Z' },
      { track: 'Dusk Again', artist: 'Made Up Trio', album: 'Kiln', artworkUrl: null, url: null, playedAt: '2027-01-10T06:34:00Z' },
    ],
    topArtists: [{ name: 'The Invented Band', plays: 41 }, { name: 'Made Up Trio', plays: 33 }, { name: 'Nobody Real', plays: 18 }, { name: 'Sample Choir', plays: 12 }, { name: 'Test Pressing', plays: 9 }],
    topSong: { track: 'Paper Lanterns', artist: 'The Invented Band', plays: 87 },
    hours: { week: 11.4, month: 15.9, year: 15.9, since: '2026-10-12' },
  },
  films: {
    recent: [
      { title: 'The Last Funicular', year: 2026, watchedOn: '2027-01-08', rating: 4.5, url: null, posterUrl: null },
      { title: 'Salt Marsh', year: 1987, watchedOn: '2027-01-05', rating: 4, url: null, posterUrl: null },
      { title: 'Two Tickets to Nowhere', year: 2024, watchedOn: '2027-01-02', rating: null, url: null, posterUrl: null },
      { title: 'A Kiln in Winter', year: 2011, watchedOn: '2026-12-28', rating: 3.5, url: null, posterUrl: null },
    ],
    yearCount: 3,
  },
  meetings: { week: { count: 9, hours: 6.5 }, month: { count: 11, hours: 8.3 }, year: { count: 11, hours: 8.3 }, updatedAt: '2027-01-10' },
  writing: { title: 'On walking the long way round', url: 'https://blog.example.com/p/the-long-way-round', publishedOn: '2027-01-06', publication: 'An Invented Blog', words: { month: 1480, year: 1480 } },
  code: { week: total(code27.slice(-7)), month: total(code27), year: total(code27), days: stepDays.slice(-7).map(({ date }, i) => ({ date, count: code27[i + 3] })) },
  heart: { now: 68 },
  tabs: { open: 143, updatedAt: '2027-01-10' },
  climbed: { metres: { month: 411, year: 411 }, floors: { month: 137, year: 137 }, peak: { name: 'Sugarloaf Mountain', metres: 395 } },
  dictated: { words: { week: 4210, month: 5130, year: 5130 }, since: null },
  claude: { messages: { week: 187, month: 264, year: 264 }, since: null },
};
writeFileSync(new URL('../../now/data/sample.json', import.meta.url), JSON.stringify(sample, null, 2) + '\n');
// The same day, but in the air: the page should lead with the flight.
const flying = structuredClone(sample);
flying.flights.current = {
  from: 'ICN', fromCity: 'Seoul', to: 'CPH', toCity: 'Copenhagen', airline: 'Korean Air', number: 'KE 9925',
  departedAt: '2027-01-10T02:10:00Z', arrivesAt: '2027-01-10T16:25:00Z', distanceKm: km('ICN', 'CPH'), aircraft: 'Boeing 787-9',
};
writeFileSync(new URL('../../now/data/sample-flying.json', import.meta.url), JSON.stringify(flying, null, 2) + '\n');
for (const [y, v] of Object.entries(sample.years)) console.log(y, v.daysKnown, v.countries.map(c => c.countryCode + c.days).join(' '), JSON.stringify({ ...v.flights, routes: undefined }), Object.entries(v.totals).map(([k, x]) => k + ' ' + x.total).join(', '));
