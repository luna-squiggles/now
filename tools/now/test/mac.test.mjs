import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { readFlights, sort } from '../mac/flighty.mjs';
import { readNotes } from '../mac/granola.mjs';
import { countMessages } from '../mac/claude.mjs';
import { countWords } from '../mac/dictated.mjs';
import { countTabs, readTabs } from '../mac/tabs.mjs';
import { FILES, add, months } from '../mac/music-export.mjs';
import { covered, hours, merge, totals } from '../mac/meetings.mjs';
import { readSent } from '../mac/whatsapp.mjs';
import { readEmails } from '../mac/mail.mjs';

const secs = s => Date.parse(s) / 1000, ms = Date.parse;

test('Flighty: only your own flights that have left, never upcoming ones or friends’', { skip: process.platform !== 'darwin' && 'Mac only' }, () => {
  const folder = mkdtempSync(join(tmpdir(), 'now-test-')), path = join(folder, 'x.db');
  try {
    const db = new DatabaseSync(path);
    db.exec(`CREATE TABLE User (remoteId); INSERT INTO User VALUES ('me');
      CREATE TABLE Airline (id, name, iata); INSERT INTO Airline VALUES ('al','Air Invented','XX');
      CREATE TABLE Airport (id, iata, icao, city, countryCode, timeZoneIdentifier);
      INSERT INTO Airport VALUES ('a','AAA','AAAA','Alpha','GB','Europe/London'),('b','BBB','BBBB','Beta','JP','Asia/Tokyo');
      CREATE TABLE UserFlight (userId, flightId, isMyFlight, isRandom, deleted);
      CREATE TABLE Flight (id, number, distance, equipmentModelName, airlineId, departureAirportId, actualArrivalAirportId, isCancelled, deleted,
        departureScheduleRunwayActual, departureScheduleGateActual, arrivalScheduleRunwayActual, arrivalScheduleGateActual, arrivalScheduleGateOriginal, lastKnownDepartureDate, lastKnownArrivalDate);`);
    const add = (id, { user = 'me', mine = 1, gone = null, cancelled = 0, left = null, landed = null, leave, arrive }) => {
      db.prepare('INSERT INTO UserFlight VALUES (?,?,?,0,?)').run(user, id, mine, gone);
      db.prepare('INSERT INTO Flight VALUES (?,?,900,?,?,?,?,?,NULL,?,NULL,?,?,?,?,?)').run(id, id, 'Kite', 'al', 'a', 'b', cancelled, left && secs(left), landed && secs(landed), landed && secs(landed) + 300, secs(arrive), secs(leave), secs(arrive));
    };
    const trip = (day, h = '09') => ({ leave: `${day}T${h}:00:00Z`, arrive: `${day}T20:00:00Z` });
    const done = day => ({ ...trip(day), left: `${day}T09:10:00Z`, landed: `${day}T20:05:00Z` });
    add('old1', done('2025-03-01')); add('old2', done('2025-11-01')); add('landed', done('2026-05-01'));
    add('friend', { ...done('2026-05-02'), user: 'pal' }); add('tracked', { ...done('2026-05-03'), mine: 0 });
    add('deleted', { ...done('2026-05-04'), gone: 1 }); add('cancelled', { ...trip('2026-05-05'), cancelled: 1 });
    add('flying', { ...trip('2026-06-01'), left: '2026-06-01T09:05:00Z' }); add('upcoming', trip('2026-07-01'));
    db.close();
    const rows = readFlights(path);
    const { flights, current } = sort(rows, ms('2026-06-01T12:00:00Z'), 2026);
    assert.deepEqual(flights.map(f => f.number), ['XX old2', 'XX landed']); // one from before, to show where the year began
    assert.deepEqual([flights[1].durationMin, flights[1].delayMin], [655, 10]);
    assert.equal(current.number, 'XX flying');
    const delayed = sort(rows, ms('2026-07-01T10:00:00Z'), 2026); // due to have left, but no sign that it has
    assert.equal(delayed.current, null);
    assert.ok(!JSON.stringify(delayed).includes('upcoming'));
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

const m = (start, end, more = {}) => ({ start: ms(`2027-01-${start}:00Z`), end: ms(`2027-01-${end}:00Z`), others: 1, ...more });
const NOW = ms('2027-01-10T12:00:00Z');

test('meetings: what counts as one', () => {
  const not = [{ others: 0 }, { declined: true }, { cancelled: true }, { allDay: true }];
  assert.equal(merge([m('08T10:00', '08T11:00'), ...not.map(x => m('08T10:00', '08T11:00', x))], [], NOW).length, 1);
  assert.equal(merge([m('10T11:30', '10T12:30'), m('11T10:00', '11T11:00')], [], NOW).length, 0); // still going; tomorrow
  assert.equal(merge([m('07T09:00', '08T09:00')], [], NOW).length, 0); // a day-long block
});

test('meetings: the same one in two calendars or in Granola is counted once', () => {
  const a = m('08T10:00', '08T11:00', { uid: 'x' });
  assert.equal(merge([a, { ...a }], [], NOW).length, 1);
  assert.equal(merge([a, { ...a, start: a.start + 864e5, end: a.end + 864e5 }], [], NOW).length, 2); // repeats weekly
  assert.equal(merge([a], [m('08T10:05', '08T10:50')], NOW).length, 1);
  assert.equal(merge([a], [m('08T10:50', '08T11:50')], NOW).length, 2); // the next one, barely touching
  assert.equal(merge([a], [m('08T10:00', '08T11:00'), m('08T10:00', '08T11:00')], NOW).length, 2); // one note each
  assert.equal(merge([{ ...a, declined: true }], [m('08T10:00', '08T11:00')], NOW).length, 1); // declined, then went
});

test('meetings: overlapping time is counted once', () => {
  assert.equal(hours([m('08T10:00', '08T11:00'), m('08T10:30', '08T11:30')]), 1.5);
  assert.equal(hours([m('08T10:00', '08T12:00'), m('08T10:30', '08T11:00'), m('08T13:00', '08T13:15')]), 2.3);
  assert.equal(hours([]), 0);
});

test('meetings: week, month and year in local time, and nothing but totals', () => {
  const t = totals([
    m('10T09:00', '10T10:00'), m('04T09:00', '04T10:00'), m('03T09:00', '03T10:00'),
    { ...m('01T00:00', '01T01:00'), start: ms('2026-12-31T16:00:00Z'), end: ms('2026-12-31T17:00:00Z') }, // 1 January in Tokyo
    { ...m('01T00:00', '01T01:00'), start: ms('2026-12-31T10:00:00Z'), end: ms('2026-12-31T11:00:00Z') },
  ], [], NOW, 'Asia/Tokyo');
  assert.deepEqual(t, { at: '2027-01-10T12:00:00.000Z', timezone: 'Asia/Tokyo', week: { count: 2, hours: 2 }, month: { count: 4, hours: 4 }, year: { count: 4, hours: 4 }, months: [] });
});

test('meetings: a total for each whole month covered, from an old NowSync or a new one', () => {
  const ev = (a, b) => ({ start: ms(a), end: ms(b), others: 1 }), events = [
    ev('2026-10-05T10:00:00Z', '2026-10-05T11:20:00Z'), ev('2026-11-30T16:00:00Z', '2026-11-30T17:00:00Z'), ev('2026-12-28T10:00:00Z', '2026-12-28T10:30:00Z')];
  const months = totals(events, [], NOW, 'Asia/Tokyo', ms('2026-09-30T15:00:00Z') - 864e5).months;
  assert.deepEqual(months, [{ month: '2026-10', count: 1, hours: 1.33 }, { month: '2026-11', count: 0, hours: 0 }, { month: '2026-12', count: 2, hours: 1.5 }]);
  const old = covered(events, NOW); // a bare list: from late December, so December isn't whole
  assert.deepEqual(totals(old.events, [], NOW, 'Asia/Tokyo', old.from).months, []);
  const lastNight = new Date(2026, 11, 31, 23).getTime(); // the same NowSync an hour before the year ends
  assert.equal(totals([], [], lastNight, Intl.DateTimeFormat().resolvedOptions().timeZone, covered([], lastNight).from).months.length, 11);
  const sent = { from: 5, events }; assert.equal(covered(sent, NOW), sent);
});

test('Granola: your own notes, times and head-counts only, each read once', async () => {
  const asked = [], notes = {
    a: { id: 'a', updated_at: '1', owner: { email: 'Me@x.test' }, title: 'SECRET', attendees: [{ email: 'you@x.test' }], calendar_event: { scheduled_start_time: '2027-01-08T10:00:00Z', scheduled_end_time: '2027-01-08T11:00:00Z', invitees: [{ email: 'me@x.test' }] } },
    b: { id: 'b', updated_at: '1', owner: { email: 'me@x.test' }, title: 'SECRET', attendees: [], calendar_event: null, transcript: [{ speaker: { source: 'microphone' }, text: 'SECRET', start_time: '2027-01-08T12:00:00Z', end_time: '2027-01-08T12:01:00Z' }, { speaker: { source: 'speaker' }, text: 'SECRET', start_time: '2027-01-08T12:20:00Z', end_time: '2027-01-08T12:30:00Z' }] },
    c: { id: 'c', updated_at: '1', owner: { email: 'you@x.test' } },
  };
  const fetch = async url => {
    const u = new URL(url), id = u.pathname.split('/')[3]; asked.push(u.pathname);
    if (id) return Response.json(notes[id]);
    return Response.json(u.searchParams.get('cursor') ? { notes: [notes.b, notes.c], hasMore: false } : { notes: [notes.a], hasMore: true, cursor: 'n' });
  };
  const opts = { key: 'k', email: 'me@x.test', since: '2027-01-01', fetch, pause: 0 };
  const kept = await readNotes(opts);
  assert.deepEqual(kept.a, { updated: '1', others: 1, start: ms('2027-01-08T10:00:00Z'), end: ms('2027-01-08T11:00:00Z') });
  assert.deepEqual([kept.b.others, kept.b.end - kept.b.start], [1, 30 * 60000]);
  assert.ok(!kept.c && !JSON.stringify(kept).includes('SECRET'));
  const before = asked.length;
  await readNotes({ ...opts, cache: kept });
  assert.equal(asked.length - before, 2); // only the list again
});

test('Claude: messages typed, by local day, without a word of them', () => {
  const line = (t, display) => JSON.stringify({ timestamp: ms(t), display, project: '/SECRET', pastedContents: { 1: 'SECRET' } });
  const log = [line('2026-12-31T16:00:00Z', 'SECRET one'), line('2027-01-01T02:00:00Z', '/Users/secret/file is broken'), line('2027-01-01T02:00:01Z', '/clear'), line('2027-01-01T02:00:02Z', '/ship-check SECRET'),
    line('2027-01-01T02:00:03Z', '!ls SECRET'), line('2027-01-01T02:00:04Z', '  '), line('2027-01-02T02:00:00Z', 'SECRET two'), line('2028-01-01T00:00:00Z', 'the future'), '{"display":"SECRET cut o'].join('\n');
  const c = countMessages(log, NOW, 'Asia/Tokyo');
  assert.deepEqual(c, { asOf: '2027-01-10T12:00:00.000Z', timezone: 'Asia/Tokyo', since: '2027-01-01', days: [{ date: '2027-01-01', messages: 2 }, { date: '2027-01-02', messages: 1 }] });
  assert.equal(countMessages('', NOW, 'UTC'), null);
});

test('Wispr Flow: words per day from every device, and an error if the file changes', () => {
  const file = days => JSON.stringify({ snapshot: { ownerUuid: 'SECRET', reconciledAt: NOW, stats: { quote: 'SECRET' }, heatmap: { account_created_at: '2026-10-09T10:00:00Z', days } } });
  const day = (date, desktop_words, mobile_words) => ({ date, desktop_words, mobile_words, desktop_apps: { SECRET: 1 }, mobile_apps: null });
  const c = countWords(file([day('2027-01-09', 40, 2), day('2027-01-08', 5, null), day('2027-01-11', 9, 0)]), 'UTC');
  assert.deepEqual(c, { asOf: '2027-01-10T12:00:00.000Z', timezone: 'UTC', since: '2026-10-09', days: [{ date: '2027-01-08', words: 5 }, { date: '2027-01-09', words: 42 }] });
  for (const bad of ['{}', file([day('2027-01-09', 'SECRET', 0)]), file([{ day: 'SECRET' }]), file(null)]) assert.throws(() => countWords(bad, 'UTC'), e => /has changed/.test(e.message) && !e.message.includes('SECRET'));
});

test('tabs: a number from the browsers that are connected, null when the organiser is off', async () => {
  const profiles = [{ name: 'SECRET', connected: true, tabs: 80, sample: ['SECRET'] }, { connected: true, tabs: 3, sample: [] }, { connected: false, tabs: 50 }];
  assert.equal(countTabs({ profiles }), 83);
  assert.equal(countTabs({ profiles: [profiles[2]] }), null);
  assert.throws(() => countTabs({ profiles: [{ connected: true, tabs: 'SECRET' }] }), e => !e.message.includes('SECRET'));
  let asked, closed = 0;
  const client = fail => async () => ({ connect: async options => { asked = options; if (fail) throw fail; return { close: () => closed++ }; }, caller: () => async action => (action === 'status' ? { profiles } : assert.fail(action)) });
  assert.equal(await readTabs('/x', client()), 83);
  assert.deepEqual([asked, closed], [{ start: false }, 1]); // never starts it
  assert.equal(await readTabs('/x', client(Object.assign(new Error(), { code: 'ECONNREFUSED' }))), null);
  await assert.rejects(readTabs('/x', client(new Error('SECRET'))), e => !e.message.includes('SECRET'));
});

// Apple's privacy copy, made up. The names of the columns are the ones public readers agree on.
const HEAD = 'Song Name,Event Type,Event Start Timestamp,Event End Timestamp,Play Duration Milliseconds,Media Duration In Milliseconds,UTC Offset In Seconds,Media Type';
const HOUR_MS = 36e5, play = (start, ms, { type = 'PLAY_END', offset = 0, length = 0, media = 'AUDIO', song = '"SECRET ""Song"", one"' } = {}) => [song, type, start, start, ms, length, offset, media].join(',');
const ACTIVITY = [HEAD,
  play('2026-01-05T10:00:00Z', HOUR_MS),
  play('2026-01-05T12:00:00.123Z', 5000, { length: 240000 }), // skipped after five seconds
  play('2026-01-31T16:00:00Z', HOUR_MS, { offset: 32400 }), // already February in Tokyo
  play('2026-02-01T03:00:00Z', HOUR_MS / 2, { offset: -18000 }), // still January in New York
  play('2026-02-10T10:00:00Z', 9e6, { length: HOUR_MS }), // longer than the song: cut
  play('2026-02-11T10:00:00Z', HOUR_MS, { type: 'LYRIC_DISPLAY' }),
  play('2026-02-12T10:00:00Z', HOUR_MS, { media: 'VIDEO' }),
  play('2026-02-13T10:00:00Z', ''), play('', HOUR_MS), play('2026-02-14T10:00:00Z', HOUR_MS, { offset: '' }),
  play('2026-04-02T10:00:00Z', 2 * HOUR_MS, { song: '"SECRET\nin two lines"' }), 'SECRET,cut short', play('2026-05-03T10:00:00Z', HOUR_MS)].join('\r\n');

test('music record: hours actually played, by month where you were', async () => {
  for (const size of [7, 1e6]) { // however the file is cut into pieces
    const bytes = Buffer.from('\uFEFF' + ACTIVITY), pieces = []; for (let i = 0; i < bytes.length; i += size) pieces.push(bytes.subarray(i, i + size));
    const got = await add('activity', pieces);
    assert.deepEqual(got.left, { 'cut to the length of the song': 1, 'not a play': 1, 'a video': 1, 'no sensible length': 1, 'no time or time zone': 2, 'not a whole row': 1 });
    assert.deepEqual(months(got, { firstYear: 2026 }), [{ month: '2026-01', hours: 1.5 }, { month: '2026-02', hours: 2 }, { month: '2026-03', hours: 0 }, { month: '2026-04', hours: 2 }]); // May isn't over
    assert.equal(months(got, { firstYear: 2026, through: '2026-05' }).at(-1).hours, 1);
    assert.deepEqual(months(got, { firstYear: 2027 }), []);
  }
  const daily = await add('daily', ['Track Description,Date Played,Play Duration Milliseconds,Media type\nSECRET - A,20260105,7200000,AUDIO\nSECRET - B,2026-01-06,3600000,VIDEO\nSECRET - C,20260201,60000,AUDIO\n']);
  assert.deepEqual(months(daily, { firstYear: 2026 }), [{ month: '2026-01', hours: 2 }]);
});

test('music record: stops and lists the columns when they are not the expected ones', async () => {
  await assert.rejects(add('activity', [ACTIVITY.replace('Play Duration Milliseconds', 'Time Played')]), e =>
    /Missing: Play Duration Milliseconds/.test(e.message) && /Time Played/.test(e.message) && !/SECRET/.test(e.message));
  await assert.rejects(add('activity', [ACTIVITY.replaceAll('PLAY_END', 'ENDED')]), /no PLAY_END events.*ENDED/);
  await assert.rejects(add('daily', ['']), /is empty/);
});

test('music record: read from a zip inside a zip, and never says what was played', { skip: process.platform !== 'darwin' && 'Mac only' }, () => {
  const folder = mkdtempSync(join(tmpdir(), 'now-test-')), scratch = join(folder, 'tmp'), inside = join(folder, 'Apple Music Activity');
  try {
    mkdirSync(scratch); mkdirSync(inside);
    const run = (...a) => spawnSync(process.execPath, [new URL('../mac/music-export.mjs', import.meta.url).pathname, ...a], { encoding: 'utf8', env: { ...process.env, TMPDIR: scratch } });
    const pack = text => {
      for (const z of ['in.zip', 'out.zip']) rmSync(join(folder, z), { force: true });
      writeFileSync(join(inside, FILES.activity.name), text);
      execFileSync('/usr/bin/zip', ['-qr', 'in.zip', 'Apple Music Activity'], { cwd: folder }); execFileSync('/usr/bin/zip', ['-q', 'out.zip', 'in.zip'], { cwd: folder });
      return join(folder, 'out.zip');
    };
    const good = run(pack(ACTIVITY));
    assert.equal(good.status, 0, good.stderr);
    assert.match(good.stdout, /2026-02  2\.0 hours/); assert.match(good.stdout, /2026-05 is left out/); assert.match(good.stdout, /Nothing was sent/);
    const bad = run(pack(ACTIVITY.replace('Event Type', 'Kind')), '--send'); // stops before anything could be sent
    assert.equal(bad.status, 1); assert.match(bad.stderr, /Missing: Event Type/);
    assert.ok(![good, bad].some(r => /SECRET/.test(r.stdout + r.stderr)));
    assert.deepEqual(readdirSync(scratch), []); // nothing left behind
  } finally { rmSync(folder, { recursive: true }); }
});

const made = (sql, look) => {
  const folder = mkdtempSync(join(tmpdir(), 'now-test-')), path = join(folder, 'x.db');
  try { const db = new DatabaseSync(path); db.exec(sql); db.close(); return look(path); } finally { rmSync(folder, { recursive: true, force: true }); }
};

test('WhatsApp: only what you sent, by local day, and never the words', () => {
  const t = s => secs(s) - 978307200, found = made(`CREATE TABLE ZWAMESSAGE (ZISFROMME, ZMESSAGETYPE, ZMESSAGEDATE, ZTEXT);
    INSERT INTO ZWAMESSAGE VALUES (1, 0, ${t('2027-01-02T10:00:00Z')}, 'LEAK'), (1, 1, ${t('2027-01-02T16:00:00Z')}, 'LEAK'), (0, 0, ${t('2027-01-02T10:00:00Z')}, 'LEAK'),
      (1, 59, ${t('2027-01-02T10:00:00Z')}, NULL), (1, 14, ${t('2027-01-02T10:00:00Z')}, NULL), (1, 0, ${t('2027-01-09T10:00:00Z')}, 'the future'), (1, 0, 0, NULL);`, path => readSent(ms('2027-01-05T00:00:00Z'), 'Asia/Tokyo', path));
  assert.deepEqual(found, { asOf: '2027-01-05T00:00:00.000Z', timezone: 'Asia/Tokyo', since: '2027-01-02', days: [{ date: '2027-01-02', sent: 1 }, { date: '2027-01-03', sent: 1 }] });
});

test('Mail: each email once, whichever folders it is in, without junk or drafts', () => {
  const at = secs('2027-01-02T10:00:00Z'), row = (id, sender, box, { global = id, deleted = 0, type = 0 } = {}) => `INSERT INTO messages VALUES (${id}, ${global}, ${sender}, ${at}, ${at}, ${box}, ${deleted}, ${type}, 'LEAK');`;
  const found = made(`CREATE TABLE mailboxes (url); INSERT INTO mailboxes VALUES ('imap://A/INBOX'), ('imap://A/Sent%20Messages'), ('imap://A/Junk'), ('imap://B/%5BGmail%5D/All%20Mail'), ('imap://B/%5BGmail%5D/Sent%20Mail'), ('imap://A/Drafts'), ('imap://A/Deleted%20Messages');
    CREATE TABLE addresses (address, comment); INSERT INTO addresses VALUES ('me@example.com', 'LEAK'), ('Me@Example.org', ''), ('friend@example.net', 'LEAK');
    CREATE TABLE labels (message_id, mailbox_id); CREATE TABLE messages (ROWID INTEGER PRIMARY KEY, global_message_id, sender, date_received, date_sent, mailbox, deleted, type, subject);
    ${row(1, 3, 1)} ${row(2, 1, 2)} ${row(3, 3, 3)} ${row(4, 2, 4)} INSERT INTO labels VALUES (4, 5); ${row(5, 3, 4)} ${row(6, 1, 6)} ${row(7, 3, 7)}
    ${row(8, 3, 7, { global: 1 })} ${row(9, 3, 1, { deleted: 1 })} ${row(10, 3, 1, { type: 5 })} ${row(11, 1, 1)}`, path => readEmails(ms('2027-01-05T00:00:00Z'), 'UTC', path));
  assert.deepEqual([found.sent, found.received, found.since], [[{ date: '2027-01-02', emails: 2 }], [{ date: '2027-01-02', emails: 3 }], '2027-01-02']);
  assert.ok(!JSON.stringify(found).includes('LEAK'));
});
