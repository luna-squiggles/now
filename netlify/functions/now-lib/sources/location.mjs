// Where you are: the places in each day, city and country only. Anything finer is refused.
import { DAY, addDays, code, countryName, instant, localDate, object, past, text, zone } from '../util.mjs';
import { town } from '../towns.mjs';

export default {
  key: 'location',

  accept(payload, state, { now }) {
    const p = object(payload, { city: text(80), countryCode: code, timezone: zone, at: instant }, 'location');
    const at = past(p.at, now, 'location.at', 40 * DAY); // a phone that was offline can catch up
    const day = localDate(at, p.timezone);
    const here = { countryCode: p.countryCode, city: town(p.countryCode, p.city) || p.city.split(',')[0].trim(), timezone: p.timezone }, old = state?.days[day];
    const same = x => x.city === here.city && x.countryCode === here.countryCode;
    const places = old ? old.places ?? [{ countryCode: old.countryCode, city: old.city, timezone: old.timezone, from: old.at, to: old.at }] : [];
    const seen = places.find(same);
    const all = seen ? places.map(x => (same(x) ? { ...x, from: Math.min(x.from, at), to: Math.max(x.to, at) } : x)) : [...places, { ...here, from: at, to: at }].slice(-60);
    const last = old?.at >= at ? { countryCode: old.countryCode, city: old.city, timezone: old.timezone, at: old.at } : { ...here, at }; // the day ended in the latest
    return { days: { ...state?.days, [day]: { ...last, places: all } } };
  },

  block(state, { now, days }) {
    const last = lastSeen(state);
    if (!last || now - last.at > 3 * DAY) return null;
    // Back through the days in a row that are known to be in this city.
    let since = localDate(last.at, last.timezone);
    for (let d = addDays(since, -1); days[d]?.some(p => p.city === last.city && p.countryCode === last.countryCode); d = addDays(d, -1)) since = d;
    return {
      city: last.city, country: countryName(last.countryCode), countryCode: last.countryCode,
      timezone: last.timezone, since, updatedAt: localDate(last.at, last.timezone),
    };
  },
};

export const lastSeen = state => Object.values(state?.days ?? {}).reduce((a, b) => (a && a.at > b.at ? a : b), null);
