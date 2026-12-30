// Meetings: six numbers, worked out on your own computer. Any other field is refused.
import { DAY, instant, localDate, number, object, past, zone } from '../util.mjs';

const total = (v, w) => object(v, { count: number(0, 20000, true), hours: number(0, 9000) }, w);

export default {
  key: 'meetings',
  accept(payload, state, { now }) {
    const p = object(payload, { at: instant, timezone: zone, week: total, month: total, year: total }, 'meetings');
    p.at = past(p.at, now, 'meetings.at', 3 * DAY);
    return state && p.at <= state.at ? state : p;
  },
  block(state, { now }) {
    if (!state || now - state.at > 3 * DAY) return null;
    const updatedAt = localDate(state.at, state.timezone);
    if (updatedAt.slice(0, 7) !== localDate(now, state.timezone).slice(0, 7)) return null; // last month's total isn't this month's
    return { week: state.week, month: state.month, year: state.year, updatedAt };
  },
};
