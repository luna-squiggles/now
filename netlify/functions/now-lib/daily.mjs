// Counts per day, sent by a phone or a computer: checked, merged and added up.
import { Bad, DAY, addDays, bool, date, instant, list, localDate, maybe, number, object, past, zone } from './util.mjs';

/**
 * The accept() of a source whose payload is { asOf, timezone, replace?, since?, days: [{ date, <field> }] }.
 * since: true  the payload also says when counting began, and the earliest answer is kept
 * grows: true  a day's count can only go up, for logs that get tidied away
 */
export const acceptDays = ({ key, field, max, since = false, grows = false }) => (payload, state, { now }) => {
  const p = object(payload, {
    asOf: instant, timezone: zone, replace: maybe(bool), ...(since && { since: date }),
    days: list((v, w) => object(v, { date, [field]: number(0, max, true) }, w), 400),
  }, key);
  const asOf = past(p.asOf, now, `${key}.asOf`, 40 * DAY);
  const today = localDate(asOf, p.timezone);
  if (new Set(p.days.map(d => d.date)).size !== p.days.length) throw new Bad(`${key}.days: the same date twice`);
  const late = state && asOf < state.asOf;
  const days = { ...state?.days };
  for (const d of p.days) {
    if (d.date > today) throw new Bad(`${key}.days: a date in the future`);
    if (since && d.date < p.since) throw new Bad(`${key}.days: a day before counting began`);
    const old = days[d.date];
    // Two days on, a day is settled: a device in a new time zone cuts old days in
    // different places, and would otherwise keep rewriting them.
    const settled = old && old.seen >= addDays(d.date, 2) && !p.replace;
    if (old && (settled || late)) continue;
    days[d.date] = { [field]: grows && !p.replace ? Math.max(old?.[field] ?? 0, d[field]) : d[field], seen: today };
  }
  const began = since && { since: state?.since < p.since ? state.since : p.since };
  return late ? { ...state, days, ...began } : { asOf, timezone: p.timezone, days, ...began };
};

/** This week (seven days), month and year added up. A period with no report in it yet is null, not zero. */
export function sums(state, field, now) {
  const today = localDate(now, state.timezone), heard = localDate(state.asOf, state.timezone);
  const from = first => (heard < first ? null : Object.entries(state.days).reduce((t, [d, v]) => (d >= first && d <= today ? t + v[field] : t), 0));
  const year = today.slice(0, 5) + '01-01';
  return {
    week: from(addDays(today, -6)), month: from(today.slice(0, 8) + '01'), year: from(year),
    since: state.since > year ? state.since : null, // only worth saying when it misses part of the year
  };
}
