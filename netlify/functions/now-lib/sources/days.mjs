// Corrections by hand, for trips the phone and flights can't see (trains, a flat phone).
// Send the whole list each time; it replaces the last one, and always wins.
import { Bad, code, date, dayNumber, list, maybe, object, text } from '../util.mjs';

export default {
  key: 'days',
  accept(payload) {
    const ranges = list((v, w) => object(v, { from: date, to: date, countryCode: code, city: maybe(text(80)) }, w), 200)(payload, 'days');
    for (const r of ranges) {
      const n = dayNumber(r.to) - dayNumber(r.from);
      if (n < 0 || n > 366) throw new Bad('days: a range must run forwards and last at most a year');
    }
    return { ranges };
  },
};
