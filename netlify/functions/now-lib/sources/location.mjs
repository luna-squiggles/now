// Where you are: one record per day, city and country only. Anything finer is refused.
import { DAY, addDays, code, countryName, instant, localDate, object, past, text, zone } from '../util.mjs';

export default {
  key: 'location',

  accept(payload, state, { now }) {
    const p = object(payload, { city: text(80), countryCode: code, timezone: zone, at: instant }, 'location');
    const at = past(p.at, now, 'location.at', 40 * DAY); // a phone that was offline can catch up
    const day = localDate(at, p.timezone);
    const days = { ...state?.days };
    if (days[day] && days[day].at >= at) return state; // late or repeated: the later record stands
    days[day] = { countryCode: p.countryCode, city: p.city, timezone: p.timezone, at };
    return { days };
  },

  block(state, { now, days }) {
    const last = lastSeen(state);
    if (!last || now - last.at > 3 * DAY) return null;
    // Back through the days in a row that are known to be in this city.
    let since = localDate(last.at, last.timezone);
    for (let d = addDays(since, -1); days[d]?.city === last.city && days[d].countryCode === last.countryCode; d = addDays(d, -1)) since = d;
    return {
      city: last.city, country: countryName(last.countryCode), countryCode: last.countryCode,
      timezone: last.timezone, since, updatedAt: localDate(last.at, last.timezone),
    };
  },
};

export const lastSeen = state => Object.values(state?.days ?? {}).reduce((a, b) => (a && a.at > b.at ? a : b), null);
