// Steps per day, from the phone's Health data.
import { Bad, DAY, addDays, date, instant, iso, list, localDate, number, object, past, zone, maybe, bool } from '../util.mjs';

export default {
  key: 'steps',

  accept(payload, state, { now }) {
    const p = object(payload, {
      asOf: instant, timezone: zone, replace: maybe(bool),
      days: list((v, w) => object(v, { date, steps: number(0, 200000, true) }, w), 400),
    }, 'steps');
    const asOf = past(p.asOf, now, 'steps.asOf', 40 * DAY);
    const today = localDate(asOf, p.timezone);
    if (new Set(p.days.map(d => d.date)).size !== p.days.length) throw new Bad('steps.days: the same date twice');
    const late = state && asOf < state.asOf;
    const days = { ...state?.days };
    for (const d of p.days) {
      if (d.date > today) throw new Bad('steps.days: a date in the future');
      const old = days[d.date];
      // Two days on, a day is settled: a phone in a new time zone cuts old days in
      // different places, and would otherwise keep rewriting them.
      const settled = old && old.seen >= addDays(d.date, 2) && !p.replace;
      if (old && (settled || late)) continue;
      days[d.date] = { steps: d.steps, seen: today };
    }
    return late ? { ...state, days } : { asOf, timezone: p.timezone, days };
  },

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
