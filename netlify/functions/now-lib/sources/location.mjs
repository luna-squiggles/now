// Where you are: the places in each day, town and country only. Anything finer is refused, and
// somewhere that isn't in the table of towns is kept as its country alone.
import { DAY, addDays, code, countryName, instant, localDate, object, past, text, zone } from '../util.mjs';
import { town } from '../towns.mjs';

const named = (v, what) => (v === undefined || v === null ? '' : text(80)(v, what)); // left out when the phone knows only the country
const sameAs = a => b => a.city === b.city && a.countryCode === b.countryCode;
const only = p => ({ ...p, city: town(p.countryCode, p.city) });

/** What's stored, with every name no finer than a town. Older versions kept whatever the phone called a place. */
export function towns(state) {
  if (!state) return state;
  return { ...state, days: Object.fromEntries(Object.entries(state.days).map(([d, day]) => {
    if (!day.places) return [d, only(day)];
    const places = [];
    for (const p of day.places.map(only)) { // two parts of one town become one place
      const i = places.findIndex(sameAs(p));
      if (i < 0) places.push(p); else places[i] = { ...places[i], from: Math.min(places[i].from, p.from), to: Math.max(places[i].to, p.to) };
    }
    return [d, { ...only(day), places }];
  })) };
}

export default {
  key: 'location',

  accept(payload, stored, { now }) {
    const state = towns(stored);
    const p = object(payload, { city: named, countryCode: code, timezone: zone, at: instant }, 'location');
    const at = past(p.at, now, 'location.at', 40 * DAY); // a phone that was offline can catch up
    const day = localDate(at, p.timezone);
    const here = { countryCode: p.countryCode, city: town(p.countryCode, p.city), timezone: p.timezone }, old = state?.days[day];
    const same = sameAs(here);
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
    if (last.city) for (let d = addDays(since, -1); days[d]?.some(p => p.city === last.city && p.countryCode === last.countryCode); d = addDays(d, -1)) since = d;
    return {
      city: last.city || null, country: countryName(last.countryCode), countryCode: last.countryCode,
      timezone: last.timezone, since: last.city ? since : null, updatedAt: localDate(last.at, last.timezone),
    };
  },
};

export const lastSeen = state => Object.values(state?.days ?? {}).reduce((a, b) => (a && a.at > b.at ? a : b), null);
