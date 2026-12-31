// The highest and lowest temperature on each day, in each town you were in, from Open-Meteo's
// records (CC BY 4.0, credited on the page). It feeds the hottest and coldest day of the year.
// Only a town's name, its position and dates are sent. Today isn't over, so it isn't counted yet.
import { DAY, HOUR, MINUTE, addDays, grab } from '../util.mjs';

const AT_ONCE = 6, LONGEST = 370; // days in one question
const keyOf = p => `${p.countryCode}|${p.city}`;

/** Days with no reading yet, as one stretch for each stay: [{ key, city, countryCode, from, to }] */
export function gaps(days, state, { today, now }) {
  const open = new Map(), out = [];
  for (const d of Object.keys(days).filter(d => d < today).sort()) for (const p of days[d]) {
    const key = keyOf(p), place = state?.places?.[key];
    if (!p.city || p.countryCode === 'XZ' || state?.temps?.[key]?.[d] || (place && !place.found && now - place.at < 7 * DAY)) continue;
    const g = open.get(key);
    if (g && g.to === addDays(d, -1) && Date.parse(d) - Date.parse(g.from) < LONGEST * DAY) g.to = d;
    else { open.set(key, { key, city: p.city, countryCode: p.countryCode, from: d, to: d }); out.push(open.get(key)); }
  }
  return out.filter(g => !(now - state?.tried?.[`${g.key}|${g.to}`] < 6 * HOUR)); // the newest days can take a while to be recorded
}

export default {
  key: 'past',
  due: (state, ctx) => !(ctx.now - state?.at < MINUTE) && gaps(ctx.days, state, ctx).length > 0,

  async refresh(state, ctx) {
    const next = { at: ctx.now, places: { ...state?.places }, temps: { ...state?.temps }, tried: {} };
    for (const [k, at] of Object.entries(state?.tried ?? {})) if (ctx.now - at < DAY) next.tried[k] = at;
    const some = gaps(ctx.days, state, ctx).slice(0, AT_ONCE);
    await Promise.all([...new Map(some.map(g => [g.key, g])).values()].filter(g => !next.places[g.key]?.found).map(async g => {
      const answer = await grab(ctx, 'https://geocoding-api.open-meteo.com/v1/search?' + new URLSearchParams({ name: g.city, count: 5, language: 'en', countryCode: g.countryCode }));
      const found = answer?.results?.find(r => r.country_code === g.countryCode);
      if (found) next.places[g.key] = { found: true, latitude: found.latitude, longitude: found.longitude };
      else if (answer) next.places[g.key] = { found: false, at: ctx.now }; // not one they know
    }));
    await Promise.all(some.map(async g => {
      const place = next.places[g.key];
      if (!place?.found) return;
      const answer = await grab(ctx, 'https://archive-api.open-meteo.com/v1/archive?' + new URLSearchParams({
        latitude: place.latitude, longitude: place.longitude, start_date: g.from, end_date: g.to, timezone: 'auto', daily: 'temperature_2m_max,temperature_2m_min',
      }));
      if (!answer) return; // no answer: ask again next time
      next.tried[`${g.key}|${g.to}`] = ctx.now;
      const d = answer.daily, read = {};
      d?.time?.forEach((date, i) => {
        const high = d.temperature_2m_max?.[i], low = d.temperature_2m_min?.[i];
        if (typeof high === 'number' && typeof low === 'number') read[date] = [high, low];
      });
      next.temps[g.key] = { ...next.temps[g.key], ...read };
    }));
    return next;
  },
};

/** One year's hottest and coldest day, only from places you were in: { hottest, coldest }, or null. */
export function extremes(state, days, year) {
  let hottest = null, coldest = null;
  for (const d of Object.keys(days).filter(d => d.startsWith(`${year}-`)).sort()) for (const p of days[d]) {
    const [high, low] = state?.temps?.[keyOf(p)]?.[d] ?? [];
    if (high === undefined) continue;
    const day = temp => ({ temp, city: p.city, countryCode: p.countryCode, date: d });
    if (!hottest || high > hottest.temp) hottest = day(high);
    if (!coldest || low < coldest.temp) coldest = day(low);
  }
  const whole = x => ({ ...x, temp: Math.round(x.temp) || 0 });
  return hottest && { hottest: whole(hottest), coldest: whole(coldest) };
}
