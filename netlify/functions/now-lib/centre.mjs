// The centre of a year: the average point on the globe of the cities it was spent in,
// each counted once for every day there. Built from city positions, never the phone's.
import airports from './airports.json' with { type: 'json' };
import cities from './cities.json' with { type: 'json' };
import places from './places.json' with { type: 'json' };
import { countryName } from './util.mjs';

export const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// A town too small for the table, known only from a flight, is put at its airport.
// A correction by hand can carry a position of its own (at).
const position = ({ countryCode, city, airport, at }) => at || (city && (cities[countryCode]?.[plain(city)] ?? airports[airport])) || null;

// Averaged as directions from the middle of the Earth, so the date line and the poles need no special care.
const rad = Math.PI / 180, tidy = n => Math.round(n * 10) / 10 || 0;
function middle(points) {
  let x = 0, y = 0, z = 0;
  for (const [lat, lon] of points) { x += Math.cos(lat * rad) * Math.cos(lon * rad); y += Math.cos(lat * rad) * Math.sin(lon * rad); z += Math.sin(lat * rad); }
  if (Math.hypot(x, y, z) < points.length * 0.01) return null; // opposite sides of the world: nowhere is the middle
  return { lat: tidy(Math.atan2(z, Math.hypot(x, y)) / rad), lon: tidy(Math.atan2(y, x) / rad) };
}

const article = new Set(['AE', 'BS', 'CF', 'DO', 'FO', 'GB', 'GM', 'KM', 'KY', 'MH', 'MV', 'NL', 'PH', 'SB', 'SC', 'US']);
/** The sea or country at a point, from a half-degree grid of the world. */
export function placeAt(lat, lon) {
  const row = Math.min(359, Math.floor((90 - lat) * 2));
  let col = Math.floor((((lon + 180) % 360) + 360) % 360 * 2);
  for (const [name, width] of places.rows[row]) if ((col -= width) < 0) {
    const n = places.names[name];
    if (/^[A-Z]{2}$/.test(n)) return (article.has(n) ? 'the ' : '') + countryName(n);
    return (/(Sea|Ocean|Gulf|Channel|Strait|Passage)$|^(Kattegat|Skagerrak)$|^(Sea|Gulf|Bay|Bight|Straits?) of /.test(n) ? 'the ' : '') + n;
  }
  return null;
}

/** days: [[date, { countryCode, city }]]. Null until two cities are in it: before that it's just where you are. */
export function centre(days) {
  const placed = days.map(([date, d]) => ({ month: +date.slice(5, 7), at: position(d) })).filter(d => d.at);
  if (new Set(placed.map(d => d.at.join())).size < 2) return null;
  const point = middle(placed.map(d => d.at));
  if (!point) return null;
  const path = [...Map.groupBy(placed, d => d.month)].flatMap(([month, ds]) => { const p = middle(ds.map(d => d.at)); return p ? [{ month, ...p }] : []; });
  return { ...point, place: placeAt(point.lat, point.lon), path: path.sort((a, b) => a.month - b.month) };
}
