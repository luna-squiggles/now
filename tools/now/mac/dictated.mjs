// Words dictated with Wispr Flow, per day, on every device signed in to your account.
// Read from the small file behind its Insights screen, which holds counts and no dictated text.
// Wispr doesn't document this file, so an update to their app could change it. If it stops
// looking right, this stops with an error and sends nothing.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { localDate } from '../../../netlify/functions/now-lib/util.mjs';

export const INSIGHTS = join(homedir(), 'Library/Application Support/Wispr Flow/insights-cache.json');

export function countWords(json, timezone) {
  const { reconciledAt, heatmap } = JSON.parse(json).snapshot ?? {};
  const count = n => { if (n != null && !(Number.isInteger(n) && n >= 0)) throw new Error('changed'); return n ?? 0; };
  try {
    const today = localDate(reconciledAt, timezone), days = heatmap.days.map(d => {
      if (!/^\d{4}-\d\d-\d\d$/.test(d.date)) throw new Error('changed');
      return { date: d.date, words: count(d.desktop_words) + count(d.mobile_words) };
    }).filter(d => d.date <= today).sort((a, b) => (a.date < b.date ? -1 : 1));
    const since = [localDate(Date.parse(heatmap.account_created_at), timezone), ...days.map(d => d.date)].sort()[0];
    return { asOf: new Date(reconciledAt).toISOString(), timezone, since, days: days.slice(-400) };
  } catch { throw new Error('Wispr Flow’s count file has changed'); }
}
export const readWords = (timezone, path = INSIGHTS) => countWords(readFileSync(path, 'utf8'), timezone);
