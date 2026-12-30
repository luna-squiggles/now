// Times and head-counts of your own Granola notes, through Granola's official API.
// Needs a personal API key, which Granola offers on its Business and Enterprise plans.
// Keeps { id: { start, end, others } } on this computer so each note is read once.
const API = 'https://public-api.granola.ai/v1';
const wait = ms => new Promise(r => setTimeout(r, ms));

export async function readNotes({ key, email, since, cache = {}, fetch = globalThis.fetch, pause = 220 }) {
  const get = async path => {
    await wait(pause); // Granola allows five requests a second
    const r = await fetch(API + path, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`Granola answered ${r.status}`);
    return r.json();
  };
  const me = email.toLowerCase(), kept = {};
  for (let cursor, more = true; more;) {
    const page = await get('/notes?' + new URLSearchParams({ created_after: since, page_size: 30, ...(cursor && { cursor }) }));
    for (const n of page.notes) {
      if (n.owner?.email?.toLowerCase() !== me) continue; // shared with you isn't the same as being there
      if (cache[n.id]?.updated === n.updated_at) { kept[n.id] = cache[n.id]; continue; }
      kept[n.id] = { updated: n.updated_at, ...await times(await get('/notes/' + n.id), me, get) };
    }
    more = page.hasMore && !!page.cursor && page.cursor !== cursor;
    cursor = page.cursor;
  }
  return kept;
}

async function times(note, me, get) {
  const people = new Set([...note.attendees ?? [], ...note.calendar_event?.invitees ?? []].map(p => p.email?.toLowerCase()).filter(e => e && e !== me));
  const others = people.size, e = note.calendar_event;
  if (e?.scheduled_start_time && e.scheduled_end_time) return { others, start: Date.parse(e.scheduled_start_time), end: Date.parse(e.scheduled_end_time) };
  // No calendar event: the first and last words say how long it ran, and a second
  // voice says somebody else was there. Nothing else is kept.
  const said = (await get(`/notes/${note.id}?include=transcript`)).transcript ?? [];
  if (!said.length) return { others: 0, start: 0, end: 0 };
  const voices = new Set(said.map(x => JSON.stringify(x.speaker))).size;
  return { others: others || voices - 1, start: Date.parse(said[0].start_time), end: Date.parse(said.at(-1).end_time) };
}
