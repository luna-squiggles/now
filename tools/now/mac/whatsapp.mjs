// How many WhatsApp messages you sent, per day, from any device linked to WhatsApp for Mac.
// Strictly read-only. Only the time and kind of your own messages are looked at: never what
// was said, who to, or in which chat. WhatsApp doesn't document this file, so an update to
// their app could change it. If it does, this stops with an error and sends nothing.
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { localDate } from '../../../netlify/functions/now-lib/util.mjs';

export const WHATSAPP = join(homedir(), 'Library/Group Containers/group.net.whatsapp.WhatsApp.shared/ChatStorage.sqlite');
const APPLE = 978307200; // their times count from 2001

// Things you wrote or shared: text, pictures, video, voice, contacts, places, links, files, GIFs and stickers.
// The rest are calls, notices and deleted messages.
const SENT = `SELECT ZMESSAGEDATE + ${APPLE} AS at FROM ZWAMESSAGE
  WHERE ZISFROMME = 1 AND ZMESSAGETYPE IN (0, 1, 2, 3, 4, 5, 7, 8, 11, 15) AND ZMESSAGEDATE > 0`;

/** Counts per day from a list of times in seconds. */
export function perDay(times, now, timezone, field) {
  const days = {};
  for (const at of times) {
    if (!(at * 1000 <= now)) continue;
    const d = localDate(at * 1000, timezone);
    days[d] = (days[d] ?? 0) + 1;
  }
  return Object.entries(days).sort().slice(-400).map(([date, n]) => ({ date, [field]: n }));
}

export function readSent(now, timezone, path = WHATSAPP) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const days = perDay(db.prepare(SENT).all().map(r => r.at), now, timezone, 'sent');
    return days.length ? { asOf: new Date(now).toISOString(), timezone, since: days[0].date, days } : null;
  } finally { db.close(); }
}
