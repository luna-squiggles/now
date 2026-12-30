// Steps per day, from the phone's Health data.
import { acceptDays } from '../daily.mjs';
import { DAY, addDays, iso, localDate } from '../util.mjs';

export default {
  key: 'steps',

  accept: acceptDays({ key: 'steps', field: 'steps', max: 200000 }),

  block(state, { now }) {
    if (!state || now - state.asOf > 3 * DAY) return null;
    const today = localDate(now, state.timezone);
    const known = from => Object.entries(state.days).filter(([d]) => d >= from && d <= today).sort().map(([d, v]) => ({ date: d, steps: v.steps }));
    const roll = days => {
      const full = days.filter(d => d.date < today); // today isn't over, so it would drag the average down
      const sum = a => a.reduce((t, d) => t + d.steps, 0);
      return { total: days.length ? sum(days) : null, dailyAverage: full.length ? Math.round(sum(full) / full.length) : null };
    };
    const week = known(addDays(today, -6));
    return {
      today: state.days[today]?.steps ?? null, asOf: iso(state.asOf),
      week: { ...roll(week), days: week }, month: roll(known(today.slice(0, 8) + '01')), year: roll(known(today.slice(0, 5) + '01-01')),
    };
  },
};
