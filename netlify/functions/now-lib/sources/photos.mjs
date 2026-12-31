// Places from the photos on your phone. The phone works out the country and city of each day by
// itself and sends only those: no picture, position, time or count ever arrives here.
import { Bad, DAY, bool, code, date, list, localDate, maybe, object, text } from '../util.mjs';
import { town } from '../towns.mjs';

// Only ever a town: see town(). What was stored before is brought into line too.
const clean = days => Object.fromEntries(Object.entries(days ?? {}).map(([d, places]) => {
  const all = places.map(p => ({ countryCode: p.countryCode, city: town(p.countryCode, p.city) }));
  return [d, all.filter((p, i) => all.findIndex(q => q.countryCode === p.countryCode && q.city === p.city) === i)];
}));

export default {
  key: 'photos',
  // Each day sent replaces that day. With replace, everything stored goes first.
  accept(payload, state, { now }) {
    const p = object(payload, { replace: maybe(bool), days: list((v, w) => object(v, { date, countryCode: code, city: maybe(text(80)) }, w), 4000) }, 'photos');
    const tomorrow = localDate(now + DAY, 'UTC');
    if (p.days.some(d => d.date > tomorrow)) throw new Bad('photos: a date in the future');
    const fresh = Object.groupBy(p.days, d => d.date);
    const days = Object.fromEntries(Object.entries(fresh).map(([d, places]) => [d, places.slice(0, 20).map(({ countryCode, city }) => ({ countryCode, city: city ?? '' }))]));
    return { days: clean({ ...(!p.replace && state?.days), ...days }) };
  },
};
