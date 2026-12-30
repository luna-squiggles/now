// How many messages you typed to Claude Code in the terminal on this Mac, per day.
// ~/.claude/history.jsonl lists each prompt you type and nothing else: not Claude's answers,
// tool results, subagents or scheduled runs. Claude Code keeps it until you delete it, while the
// full transcripts go after 30 days. Only the time and the first character or so are looked at.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { localDate } from '../../../netlify/functions/now-lib/util.mjs';

export const HISTORY = join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'history.jsonl');

export function countMessages(jsonl, now, timezone) {
  const days = {}; let since = null;
  for (const line of jsonl.split('\n')) {
    let entry; try { entry = JSON.parse(line); } catch { continue; } // e.g. a line still being written
    if (typeof entry?.timestamp !== 'number' || typeof entry.display !== 'string' || entry.timestamp > now) continue;
    const day = localDate(entry.timestamp, timezone);
    if (!since || day < since) since = day;
    if (!entry.display.trim() || /^\s*(!|\/[a-z][\w:-]*(\s|$))/i.test(entry.display)) continue; // shell and slash commands aren't messages
    days[day] = (days[day] ?? 0) + 1;
  }
  return since && { asOf: new Date(now).toISOString(), timezone, since, days: Object.entries(days).sort().slice(-400).map(([date, messages]) => ({ date, messages })) };
}
export const readMessages = (now, timezone, path = HISTORY) => countMessages(readFileSync(path, 'utf8'), now, timezone);
