// Corrections by hand, for trips the phone and flights can't see (trains, a flat phone).
// Send the whole list each time; it replaces the last one, and always wins.
// A range settles its days, except that landing or leaving on one still counts. Ranges can overlap:
// all of them count. With "also": true it adds a place to whatever else is known of those days.
// A day at sea has the country code "XZ" (the usual code for international waters) and no city.
// "at" is only for a place too small for the city table: its public position, to a tenth of a degree.
// It's used for the centre of the year and never leaves the server.
import { Bad, bool, code, date, dayNumber, list, maybe, number, object, text } from '../util.mjs';

const position = (v, w) => {
  if (!Array.isArray(v) || v.length !== 2) throw new Bad(`${w}: expected [latitude, longitude]`);
  return [number(-90, 90)(v[0], w), number(-180, 180)(v[1], w)].map(n => Math.round(n * 10) / 10);
};

export default {
  key: 'days',
  accept(payload) {
    const ranges = list((v, w) => object(v, { from: date, to: date, countryCode: code, city: maybe(text(80)), at: maybe(position), also: maybe(bool) }, w), 200)(payload, 'days');
    for (const r of ranges) {
      const n = dayNumber(r.to) - dayNumber(r.from);
      if (n < 0 || n > 366) throw new Bad('days: a range must run forwards and last at most a year');
    }
    if (ranges.some(r => r.countryCode === 'XZ' && (r.city || r.at))) throw new Bad('days: a day at sea has no city');
    return { ranges };
  },
};
