// Small helpers shared by the sources.
export const DAY = 864e5, HOUR = 36e5, MINUTE = 6e4;

const formats = new Map();
/** The calendar date (YYYY-MM-DD) at an instant, in a time zone. */
export function localDate(ms, tz = 'UTC') {
  let f = formats.get(tz);
  if (!f) formats.set(tz, f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }));
  return f.format(ms);
}
export const dayNumber = date => Date.parse(date + 'T00:00:00Z') / DAY;
export const addDays = (date, n) => new Date((dayNumber(date) + n) * DAY).toISOString().slice(0, 10);
export const daysInYear = y => dayNumber(`${+y + 1}-01-01`) - dayNumber(`${y}-01-01`);

const names = new Intl.DisplayNames('en-GB', { type: 'region' });
export const countryName = code => names.of(code);

/** Thrown for input we refuse. The message goes back to the (authenticated) sender. */
export class Bad extends Error {}
const bad = (what, why) => { throw new Bad(`${what}: ${why}`); };

/** Checks an object has only the named fields, and runs each one's check. */
export function object(value, fields, what) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) bad(what, 'expected an object');
  for (const k of Object.keys(value)) if (!Object.hasOwn(fields, k)) bad(what, 'unknown field ' + k.slice(0, 40));
  return Object.fromEntries(Object.entries(fields).map(([k, check]) => [k, check(value[k], `${what}.${k}`)]));
}
export const list = (check, max) => (v, what) => {
  if (!Array.isArray(v)) bad(what, 'expected a list');
  if (v.length > max) bad(what, `more than ${max} entries`);
  return v.map((x, i) => check(x, `${what}[${i}]`));
};
export const maybe = check => (v, what) => (v === undefined || v === null || v === '' ? null : check(v, what));
export const text = (max = 100) => (v, what) => {
  if (typeof v !== 'string') bad(what, 'expected text');
  const clean = v.replace(/[\s\p{Cc}]+/gu, ' ').trim();
  if (!clean) bad(what, 'empty');
  if (clean.length > max) bad(what, `longer than ${max} characters`);
  return clean;
};
export const match = (re, name) => (v, what) => (typeof v === 'string' && re.test(v) ? v : bad(what, 'expected ' + name));
export const number = (min, max, whole = false) => (v, what) =>
  (typeof v === 'number' && v >= min && v <= max && (!whole || Number.isInteger(v)) ? v : bad(what, `expected a number from ${min} to ${max}`));
export const bool = (v, what) => (typeof v === 'boolean' ? v : bad(what, 'expected true or false'));
export const code = match(/^[A-Z]{2}$/, 'a two-letter country code');
export const date = (v, what) => (/^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(dayNumber(v)) && addDays(v, 0) === v ? v : bad(what, 'expected a date'));
export const zone = (v, what) => {
  try { if (typeof v === 'string' && v.length < 60) { localDate(0, v); return v; } } catch { /* falls through */ }
  bad(what, 'expected a time zone');
};
/** An instant in ISO form with a zone, returned as milliseconds. */
export const instant = (v, what) => {
  const ms = typeof v === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:?\d\d)$/.test(v) ? Date.parse(v) : NaN;
  return isNaN(ms) ? bad(what, 'expected a time such as 2027-01-01T09:00:00Z') : ms;
};
/** An instant that isn't in the future, allowing for clocks that disagree a little. */
export const past = (ms, now, what, oldest = Infinity) => {
  if (ms > now + 10 * MINUTE) bad(what, 'is in the future');
  if (ms < now - oldest) bad(what, 'is too old');
  return Math.min(ms, now);
};
export const iso = ms => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z');

/** Fetch with a time limit and an honest name. Null when it fails for any reason. */
export async function grab(ctx, url, type = 'json', options = {}) {
  try {
    const r = await ctx.fetch(url, { ...options, signal: AbortSignal.timeout(4000), headers: { 'user-agent': 'now-page/1.0 (personal website)', ...options.headers } });
    if (!r.ok) return null;
    return await r[type]();
  } catch { return null; }
}
