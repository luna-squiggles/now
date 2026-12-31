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

export const monthsOf = year => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);

/**
 * One year of counts: { total, since, until, months }, or null when nothing was counted in it.
 *   days   { date: number }
 *   since  the day counting began, if known    heard  the last day it was heard from, if it can go quiet
 *   gaps   a month with no days in it wasn't measured. Without this it was, and came to nothing
 */
export function yearOf(days, { year, today, since = null, heard = today, gaps = false, round = n => n }) {
  const first = `${year}-01-01`, last = `${year}-12-31`, end = last < today ? last : today;
  if (first > today || heard < first || (since && since > end)) return null;
  const inside = Object.entries(days).filter(([d]) => d >= first && d <= end);
  if (gaps && !inside.length) return null;
  const sum = some => round(some.reduce((t, [, n]) => t + n, 0));
  return {
    total: sum(inside),
    since: since > first ? since : null,
    until: heard < (last < today ? last : addDays(today, -3)) ? heard : null,
    months: monthsOf(year).map(m => {
      const some = inside.filter(([d]) => d.startsWith(m));
      return `${m}-01` > end || heard < `${m}-01` || (since && since.slice(0, 7) > m) || (gaps && !some.length) ? null : sum(some);
    }),
  };
}

/** The same for a source made with acceptDays. One that doesn't say when it began, began with its first day. */
export function yearOfState(state, field, year, today, began) {
  if (!state) return null;
  const days = Object.fromEntries(Object.entries(state.days).map(([d, v]) => [d, v[field]]));
  const since = state.since ?? [...Object.keys(days), ...(began ? [began] : [])].sort()[0];
  return yearOf(days, { year, today, since, heard: localDate(state.asOf, state.timezone), gaps: !state.since });
}

/** A number for each day from 1 January, null where there is none. This year and last year only. */
export function everyDay(days, year, today) {
  if (year < +today.slice(0, 4) - 1) return null;
  const out = [];
  for (let d = `${year}-01-01`; d <= today && d <= `${year}-12-31`; d = addDays(d, 1)) out.push(days[d] ?? null);
  return out;
}
