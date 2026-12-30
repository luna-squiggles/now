// Counts meetings. Only times and head-counts come in, and only totals go out.
//
// A meeting: at least one other person who hasn't declined, not declined by you, not
// cancelled, not all day (or over 12 hours), and already over. It belongs to the day it
// started. Where meetings overlap the shared time is counted once.
import { HOUR, addDays, localDate } from '../../../netlify/functions/now-lib/util.mjs';

const isMeeting = (m, now) => m.others >= 1 && !m.allDay && !m.declined && !m.cancelled && m.end > m.start && m.end - m.start <= 12 * HOUR && m.end <= now;
const shared = (a, b) => Math.min(a.end, b.end) - Math.max(a.start, b.start);

/** events: from the calendar. notes: from Granola. Each { uid?, start, end, others, ... } in milliseconds. */
export function merge(events, notes, now) {
  const seen = new Set(), found = [];
  for (const e of events.filter(e => isMeeting(e, now))) {
    const key = `${e.uid}|${e.start}`; // the same invitation in two calendars
    if (e.uid && seen.has(key)) continue;
    seen.add(key);
    found.push({ start: e.start, end: e.end });
  }
  const free = new Set(found); // each meeting takes at most one note from Granola
  for (const n of notes.filter(n => isMeeting(n, now)).sort((a, b) => a.start - b.start)) {
    const twin = [...free].filter(m => shared(m, n) >= Math.min(m.end - m.start, n.end - n.start) / 2).sort((a, b) => shared(b, n) - shared(a, n))[0];
    if (twin) free.delete(twin); else found.push({ start: n.start, end: n.end });
  }
  return found;
}

export function hours(meetings) {
  let total = 0, until = -Infinity;
  for (const m of [...meetings].sort((a, b) => a.start - b.start)) {
    total += Math.max(0, m.end - Math.max(m.start, until));
    until = Math.max(until, m.end);
  }
  return Math.round(total / HOUR * 10) / 10;
}

export function totals(events, notes, now, timezone) {
  const today = localDate(now, timezone);
  const all = merge(events, notes, now).map(m => ({ ...m, day: localDate(m.start, timezone) }));
  const since = from => { const some = all.filter(m => m.day >= from); return { count: some.length, hours: hours(some) }; };
  return {
    at: new Date(now).toISOString(), timezone,
    week: since(addDays(today, -6)), month: since(today.slice(0, 8) + '01'), year: since(today.slice(0, 5) + '01-01'),
  };
}
