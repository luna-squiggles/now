// How many tabs are open, from the tab organiser's own local connection. Its answer also has a
// few titles in it: only the numbers are taken. Never starts it, and never changes anything.
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The total over connected browser profiles. Null when none are, which isn't the same as no tabs. */
export function countTabs(status) {
  const open = status.profiles.filter(p => p.connected === true).map(p => p.tabs);
  if (!open.every(Number.isInteger)) throw new Error('the tab organiser’s answer has changed');
  return open.length ? open.reduce((a, b) => a + b, 0) : null;
}

export async function readTabs(folder, load = path => import(pathToFileURL(path))) {
  const { connect, caller } = await load(join(folder.replace(/^~(?=\/)/, homedir()), 'server/client.js'));
  let ws;
  try { ws = await connect({ start: false }); } catch (e) { if (e.code === 'ECONNREFUSED') return null; throw new Error('the tab organiser didn’t accept the connection'); }
  let timer;
  try {
    return countTabs(await Promise.race([caller(ws)('status'), new Promise((_, no) => { timer = setTimeout(no, 5000, new Error('the tab organiser didn’t answer')); })]));
  } finally { clearTimeout(timer); ws.close(); }
}
