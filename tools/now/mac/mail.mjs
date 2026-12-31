// How many emails you sent and received, per day, from every account in Apple Mail.
// Strictly read-only. Only times, folders and whether an address is your own are looked at: never
// subjects, names or text. Junk and drafts don't count. What's in the bin was still received,
// but nothing remembers it once the bin is emptied, so a day keeps the highest count it has had. An update to Mail could change this file.
// If it does, this stops with an error and sends nothing.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { perDay } from './whatsapp.mjs';

const MAIL = join(homedir(), 'Library/Mail');
/** Mail's own index, in the newest of its numbered folders. Null without Mail, or without leave to look. */
export function findMail(folder = MAIL) {
  try {
    const versions = readdirSync(folder).filter(f => /^V\d+$/.test(f)).sort((a, b) => b.slice(1) - a.slice(1));
    return versions.map(v => join(folder, v, 'MailData/Envelope Index')).find(f => existsSync(f)) ?? null;
  } catch { return null; }
}

// A message can be in several folders, and Gmail's are labels. Your addresses are whichever ones the sent folders are from.
const EMAILS = `
  WITH held AS (SELECT ROWID AS id, mailbox FROM messages UNION SELECT message_id, mailbox_id FROM labels),
    placed AS (SELECT h.id, lower(b.url) AS url FROM held h JOIN mailboxes b ON b.ROWID = h.mailbox),
    sent AS (SELECT DISTINCT id FROM placed WHERE url LIKE '%/sent%'),
    unwanted AS (SELECT DISTINCT id FROM placed WHERE url LIKE '%/junk%' OR url LIKE '%/spam%' OR url LIKE '%/drafts%' OR url LIKE '%/outbox%'),
    mine AS (SELECT DISTINCT lower(a.address) AS address FROM sent JOIN messages m ON m.ROWID = sent.id JOIN addresses a ON a.ROWID = m.sender)
  SELECT min(coalesce(nullif(m.date_received, 0), m.date_sent)) AS at, max(m.ROWID IN (SELECT id FROM sent)) AS sent,
    max(lower(a.address) IN (SELECT address FROM mine)) AS own
  FROM messages m LEFT JOIN addresses a ON a.ROWID = m.sender
  WHERE m.deleted = 0 AND m.type = 0 AND m.ROWID NOT IN (SELECT id FROM unwanted)
  GROUP BY m.global_message_id`;

export function readEmails(now, timezone, path = findMail()) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const rows = db.prepare(EMAILS).all().filter(r => r.at > 0);
    const sent = perDay(rows.filter(r => r.sent).map(r => r.at), now, timezone, 'emails'), received = perDay(rows.filter(r => !r.sent && !r.own).map(r => r.at), now, timezone, 'emails');
    const since = [...sent, ...received].map(d => d.date).sort()[0];
    return since ? { asOf: new Date(now).toISOString(), timezone, since, sent, received } : null;
  } finally { db.close(); }
}
