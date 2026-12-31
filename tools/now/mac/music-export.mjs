// Hours of music for each month, from the copy of your data Apple gives you (privacy.apple.com, then
// "Request a copy of your data", then "Apple Media Services information"). Run it by hand:
//   node tools/now/mac/music-export.mjs <the zip, or a csv from it>          adds up and shows the hours
//   node tools/now/mac/music-export.mjs <the zip, or a csv from it> --send   sends those hours to your page
//   --through 2026-12   says the record is whole up to the end of that month
//
// The file is read on this Mac. Only a number of hours for each month is shown or sent: no song,
// artist, date or device. Nothing is kept.
//
// Apple doesn't publish what's in these files. The names below are the ones that several public readers
// of 2026 copies agree on. If a file has others, this stops and lists them.
import { execFileSync, spawn } from 'node:child_process';
import { createReadStream, mkdtempSync, openSync, closeSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DAY_MS = 864e5, MINUTES = 60000;
export const FILES = {
  // One row for each thing that happened in the player, with how long was really played.
  activity: { name: 'Apple Music Play Activity.csv', columns: ['Event Type', 'Event Start Timestamp', 'Play Duration Milliseconds', 'UTC Offset In Seconds', 'Media Type'], extra: ['Event End Timestamp', 'Media Duration In Milliseconds'] },
  // One row for each song on each day.
  daily: { name: 'Apple Music - Play History Daily Tracks.csv', columns: ['Date Played', 'Play Duration Milliseconds'], extra: ['Media type'] },
};

/** Reads a CSV in pieces and gives each row's wanted columns to `row`. Throws if a needed column isn't there. */
export async function readCsv(pieces, { name, columns, extra = [] }, row) {
  let cells = [], cell = '', quoted = false, quote = false, at = null, width = 0;
  const line = () => {
    cells.push(cell); cell = '';
    const c = cells; cells = [];
    if (c.length === 1 && !c[0].trim()) return;
    if (!at) {
      const header = c.map(s => s.replace(/^\uFEFF/, '').trim()), missing = columns.filter(n => !header.includes(n));
      if (missing.length) throw new Error(`"${name}" isn't laid out as expected, so nothing was counted.\nMissing: ${missing.join(', ')}\nIt has: ${header.map(h => h.slice(0, 60)).join(', ')}`);
      at = Object.fromEntries([...columns, ...extra].map(n => [n, header.indexOf(n)])); width = header.length;
      return;
    }
    if (c.length !== width) return row(null); // not a row this can be sure of
    row(Object.fromEntries(Object.entries(at).map(([n, i]) => [n, i < 0 ? '' : c[i].trim()])));
  };
  const text = new TextDecoder();
  const read = s => {
    for (const ch of s) {
      if (quoted) {
        if (quote) { quote = false; if (ch === '"') { cell += ch; continue; } quoted = false; } // "" inside quotes is a quote mark
        else if (ch === '"') { quote = true; continue; } else { cell += ch; continue; }
      }
      if (ch === '"' && !cell) quoted = true;
      else if (ch === ',') { cells.push(cell); cell = ''; }
      else if (ch === '\n') line();
      else if (ch !== '\r') cell += ch;
    }
  };
  for await (const piece of pieces) read(typeof piece === 'string' ? piece : text.decode(piece, { stream: true }));
  read(text.decode());
  if (cell || cells.length) line();
  if (!at) throw new Error(`"${name}" is empty`);
}

const whole = s => (/^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN);
const instant = s => (/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d(\.\d+)?)?( ?(Z|UTC))?$/.test(s) ? Date.parse(s.replace(' ', 'T').replace(/ ?(Z|UTC)$/, '') + 'Z') : NaN);

/** -> { kind, ms: { 'YYYY-MM': ms }, last: the latest date in it, rows, left: { why: rows } } */
export async function add(kind, pieces) {
  const ms = {}, left = {}, types = new Set(), out = why => { left[why] = (left[why] ?? 0) + 1; };
  let last = '', rows = 0, counted = 0;
  await readCsv(pieces, FILES[kind], r => {
    rows++;
    if (!r) return out('not a whole row');
    let day, played = whole(r['Play Duration Milliseconds']);
    if (kind === 'activity') {
      types.add(r['Event Type']);
      if (r['Event Type'] !== 'PLAY_END') return out('not a play');
      const start = instant(r['Event Start Timestamp'] || r['Event End Timestamp']), offset = whole(r['UTC Offset In Seconds']);
      if (isNaN(start) || isNaN(offset) || Math.abs(offset) > 14 * 3600) return out('no time or time zone');
      day = new Date(start + offset * 1000).toISOString().slice(0, 10); // the date where you were
      const length = whole(r['Media Duration In Milliseconds']); // 0 or empty for radio
      if (length > 0 && played > length) { out('cut to the length of the song'); played = length; }
    } else {
      const m = /^(\d{4})-?(\d\d)-?(\d\d)$/.exec(r['Date Played']);
      if (!m) return out('no time or time zone');
      day = m.slice(1).join('-');
    }
    if (day > last) last = day;
    if (/video/i.test(r['Media Type'] ?? r['Media type'])) return out('a video');
    if (!(played >= 0) || played > DAY_MS * (kind === 'daily' ? 2 : 1)) return out('no sensible length'); // a skipped song counts for the part that was played
    ms[day.slice(0, 7)] = (ms[day.slice(0, 7)] ?? 0) + played;
    counted++;
  });
  if (kind === 'activity' && rows && !types.has('PLAY_END')) throw new Error(`"${FILES.activity.name}" has no PLAY_END events, so nothing was counted. It has: ${[...types].slice(0, 20).map(t => t.slice(0, 40) || '(empty)').join(', ')}`);
  if (!counted) throw new Error(`"${FILES[kind].name}" has no plays that could be counted`);
  return { kind, ms, last, rows, left };
}

const next = month => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7); };

/** Whole months only, from the first in the record. The one it ends in is left out, unless you say it's finished. */
export function months({ ms, last }, { firstYear, through = '' }) {
  const first = Object.keys(ms).sort()[0], out = [];
  for (let m = first; m < last.slice(0, 7) || (through && m <= through); m = next(m)) {
    if (+m.slice(0, 4) >= firstYear) out.push({ month: m, hours: Math.min(744, Math.round((ms[m] ?? 0) / (60 * MINUTES) * 100) / 100) });
  }
  return out;
}

/** Finds the two files in a csv or a zip, looking into zips inside it, and gives each to `use` as a stream. */
export async function open(path, use) {
  const known = name => Object.keys(FILES).find(k => FILES[k].name === basename(name));
  if (/\.csv$/i.test(path)) {
    const kind = known(path) ?? Object.keys(FILES).find(k => basename(path).startsWith(FILES[k].name.replace(/\.csv$/, '')));
    if (!kind) throw new Error(`expected ${Object.values(FILES).map(f => `"${f.name}"`).join(' or ')}`);
    return use(kind, createReadStream(path));
  }
  const folder = mkdtempSync(join(tmpdir(), 'music-export-')); // yours alone, and gone at the end
  let n = 0;
  const literal = s => s.replace(/[[\]*?\\]/g, '\\$&'); // unzip reads names as patterns
  const look = async (zip, depth) => {
    const names = execFileSync('/usr/bin/unzip', ['-Z1', zip], { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean);
    for (const name of names) {
      const kind = known(name);
      if (kind) {
        const child = spawn('/usr/bin/unzip', ['-p', zip, literal(name)], { stdio: ['ignore', 'pipe', 'ignore'] });
        const done = new Promise((yes, no) => child.on('error', no).on('close', code => (code ? no(new Error(`"${basename(name)}" couldn't be unpacked`)) : yes())));
        done.catch(() => {});
        try { await use(kind, child.stdout); } catch (e) { child.kill(); throw e; }
        await done;
      } else if (/\.zip$/i.test(name) && depth < 4) {
        const inner = join(folder, `${++n}.zip`), to = openSync(inner, 'wx', 0o600);
        try { execFileSync('/usr/bin/unzip', ['-p', zip, literal(name)], { stdio: ['ignore', to, 'ignore'] }); } finally { closeSync(to); }
        await look(inner, depth + 1);
      }
    }
  };
  try { await look(path, 0); } finally { rmSync(folder, { recursive: true, force: true }); }
}

async function main([path, ...rest]) {
  const through = rest.includes('--through') ? rest[rest.indexOf('--through') + 1] : '';
  if (!path || path.startsWith('--') || (rest.includes('--through') && !/^\d{4}-(0[1-9]|1[0-2])$/.test(through))) throw new Error('usage: node tools/now/mac/music-export.mjs <the zip, or a csv from it> [--send] [--through 2026-12]');
  if (through > new Date().toISOString().slice(0, 7)) throw new Error('--through can only name a month that has come');
  const { firstYear = new Date().getFullYear() } = JSON.parse(readFileSync(new URL('../../../now/config.json', import.meta.url), 'utf8'));
  const found = {}, problems = {};
  await open(path, async (kind, pieces) => {
    if (found[kind] || problems[kind]) throw new Error(`there's more than one "${FILES[kind].name}" in there. Give one at a time.`);
    try { found[kind] = await add(kind, pieces); } catch (e) { problems[kind] = e; }
  });
  for (const e of Object.values(problems)) console.error(e.message);
  if (Object.keys(problems).length) throw new Error('Stopped. Nothing was sent.');
  if (!Object.keys(found).length) throw new Error(`neither ${Object.values(FILES).map(f => `"${f.name}"`).join(' nor ')} is in there`);

  for (const f of Object.values(found)) {
    console.log(`${FILES[f.kind].name}: ${f.rows} rows, up to ${f.last.slice(0, 7)}`);
    for (const [why, n] of Object.entries(f.left)) console.log(`  ${n} ${why}`);
  }
  const best = found.activity ?? found.daily, list = months(best, { firstYear, through }), other = found.activity && found.daily;
  if (!list.length) throw new Error('no whole month to count yet');
  for (const { month, hours } of list) console.log(`${month}  ${hours.toFixed(1)} hours${other ? `  (the daily file says ${((other.ms[month] ?? 0) / (60 * MINUTES)).toFixed(1)})` : ''}`);
  if (other) console.log('If the two disagree by much, look into it before sending.');
  if (list.at(-1).month < best.last.slice(0, 7)) console.log(`${best.last.slice(0, 7)} is left out: the record ends partway through it. If it's whole, add --through ${best.last.slice(0, 7)}`);
  if (!rest.includes('--send')) return console.log('Nothing was sent. Add --send to send these hours.');

  const { url } = JSON.parse(readFileSync(join(homedir(), '.config/now/sync.json'), 'utf8'));
  if (!url?.startsWith('https://')) throw new Error('add the url to ~/.config/now/sync.json first');
  const token = execFileSync('/usr/bin/security', ['find-generic-password', '-s', 'now-page', '-a', 'token', '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const r = await fetch(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000), body: JSON.stringify({ music: { months: list } }), headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } });
  const answer = await r.json().catch(() => ({}));
  if (r.status !== 200) throw new Error(`the site answered ${r.status} ${JSON.stringify(answer.errors ?? answer.error ?? '')}`);
  console.log(`Sent ${list.length} months.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1; });
