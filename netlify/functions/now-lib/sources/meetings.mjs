// Meetings: totals worked out on your own computer. Any other field is refused.
//
// The computer sends this week, month and year, and a total for each whole month its calendar
// still covers. Each month and year is kept here under its own name, so a new year starts its
// own total and leaves the old one alone.
import { monthsOf } from '../daily.mjs';
import { DAY, addDays, instant, list, localDate, match, maybe, number, object, past, zone } from '../util.mjs';

const count = number(0, 20000, true), hours = number(0, 9000);
const total = (v, w) => object(v, { count, hours }, w);
const named = list((v, w) => object(v, { month: match(/^\d{4}-(0[1-9]|1[0-2])$/, 'a month such as 2027-01'), count, hours }, w), 120);
const day = s => localDate(s.at, s.timezone);

/** Every month and year known so far, including what an older version stored without naming it. */
function kept(state) {
  if (!state) return { months: {}, years: {} };
  const today = day(state);
  return { months: { [today.slice(0, 7)]: state.month, ...state.months }, years: { [today.slice(0, 4)]: state.year, ...state.years } };
}

export default {
  key: 'meetings',
  accept(payload, state, { now }) {
    const { months: sent, ...p } = object(payload, { at: instant, timezone: zone, week: total, month: total, year: total, months: maybe(named) }, 'meetings');
    p.at = past(p.at, now, 'meetings.at', 3 * DAY);
    if (state && p.at < state.at) return state;
    const { months, years } = kept(state), today = day(p), month = today.slice(0, 7);
    // A month that's over can still gain a meeting, but calendars also tidy old ones away, so it never shrinks.
    for (const { month: m, ...t } of sent ?? []) if (m < month && !(months[m]?.count >= t.count)) months[m] = t;
    months[month] = p.month;
    years[today.slice(0, 4)] = p.year;
    return { ...p, months, years };
  },

  year(state, year, { today }) {
    if (!state) return null;
    const { months, years } = kept(state), heard = day(state), last = `${year}-12-31`, end = last < today ? last : today;
    const names = monthsOf(year).filter(m => `${m}-01` <= end && m <= heard.slice(0, 7)), known = names.filter(m => months[m]);
    const added = known.reduce((t, m) => ({ count: t.count + months[m].count, hours: t.hours + months[m].hours }), { count: 0, hours: 0 });
    // The year's own total stops when the year does; the months can still be put right afterwards.
    const best = years[year] && years[year].count >= added.count ? years[year] : known.length ? added : null;
    if (!best) return null;
    const row = field => monthsOf(year).map(m => (known.includes(m) ? months[m][field] : null)), round = n => n === null ? null : Math.round(n * 10) / 10;
    return {
      total: best.count, hours: round(best.hours), months: row('count'), hoursByMonth: row('hours').map(round),
      since: best === added && known[0] !== `${year}-01` ? `${known[0]}-01` : null,
      until: heard < (last < today ? last : addDays(today, -3)) ? heard : null,
    };
  },

  block(state, { now }) {
    if (!state || now - state.at > 3 * DAY) return null;
    const updatedAt = day(state);
    if (updatedAt.slice(0, 7) !== localDate(now, state.timezone).slice(0, 7)) return null; // last month's total isn't this month's
    return { week: state.week, month: state.month, year: state.year, updatedAt };
  },
};
