// Music from the phone's Music app. Cover art and links come from Apple's public
// lookup, by the song's catalogue number.
import { yearOf } from '../daily.mjs';
import { Bad, DAY, HOUR, MINUTE, addDays, date, grab, instant, iso, list, localDate, match, maybe, number, object, past, text } from '../util.mjs';

const song = { track: text(200), artist: text(200), album: maybe(text(200)), storeId: maybe(match(/^\d{1,20}$/, 'a store number')) };
const same = (a, b) => a.track === b.track && a.artist === b.artist;
const onlyFrom = (url, host) => { try { const u = new URL(url); return u.protocol === 'https:' && host.test(u.hostname) ? url : null; } catch { return null; } };

// Minutes per day, counted by the phone as songs are finished. The phone's own count for a day only
// grows, so the larger number is the newer one; after a reinstall it can't undo what's here.
function tally(sent, old, tomorrow) {
  if (!sent) return old ?? null;
  const days = { ...old?.days };
  for (const d of sent.days) {
    if (d.date > tomorrow || d.date < sent.since) throw new Bad('music.listened: a day outside what was measured');
    days[d.date] = Math.max(days[d.date] ?? 0, d.minutes);
  }
  return { since: old && old.since < sent.since ? old.since : sent.since, days };
}

function hours(listened, today) {
  if (!listened) return null;
  const sum = from => Math.round(Object.entries(listened.days).reduce((t, [d, m]) => (d >= from && d <= today ? t + m : t), 0) / 6) / 10;
  return { week: sum(addDays(today, -6)), month: sum(today.slice(0, 8) + '01'), year: sum(today.slice(0, 5) + '01-01'), since: listened.since };
}

// The songs your Apple Music account played last, on any device and streamed or not. Apple gives
// their order and no times. So a song gets a time only when it's newly at the top since a look
// not long before: that's when it was first seen there. Otherwise it has none.
function fromAccount(payload, state, now) {
  const p = object(payload, { at: instant, account: list((v, w) => object(v, song, w), 30) }, 'music');
  const at = past(p.at, now, 'music.at', 40 * DAY), old = state?.account;
  if (old && at <= old.at) return state;
  const top = old?.songs[0], recently = old && at - old.at <= 12 * HOUR;
  const until = top ? p.account.findIndex(s => same(s, top)) : -1; // those above the old top one are new
  const songs = p.account.slice(0, 10).map((s, i) => ({ ...s, playedAt: i < until ? (recently ? at : null) : old?.songs.find(x => same(x, s))?.playedAt ?? null }));
  // Only the newest is known to have been at the top at that moment.
  songs.forEach((s, i) => { if (i && i < until) s.playedAt = null; });
  return { at, playing: false, recent: [], topArtists: [], links: {}, ...state, account: { at, songs } };
}

/** The account's songs and the phone's own, newest first as far as anyone can tell. */
function together(state, now) {
  const own = state.recent, account = state.account && now - state.account.at <= 7 * DAY ? state.account.songs : [];
  if (!account.length) return own;
  const timed = account.map(s => ({ ...s, playedAt: Math.max(s.playedAt ?? 0, own.find(o => same(o, s))?.playedAt ?? 0) || null }));
  const rest = own.filter(o => !account.some(s => same(s, o)));
  // Something from the phone goes on top only if it's playing now, or is certainly newer.
  const newer = rest.filter((o, i) => (state.playing && o === own[0]) || (timed[0].playedAt && o.playedAt > timed[0].playedAt));
  const all = [...newer, ...timed, ...rest.filter(o => !newer.includes(o))];
  const now1 = state.playing && all.find(s => same(s, own[0]));
  return (now1 ? [now1, ...all.filter(s => s !== now1)] : all).slice(0, 10);
}

export default {
  key: 'music',

  accept(payload, state, { now }) {
    if (payload && typeof payload === 'object' && 'account' in payload) return fromAccount(payload, state, now);
    const p = object(payload, {
      at: instant, playing: maybe((v, w) => object(v, song, w)),
      recent: list((v, w) => object(v, { ...song, playedAt: instant }, w), 50),
      topArtists: list((v, w) => object(v, { name: text(200), plays: number(1, 1e6, true) }, w), 20),
      listened: maybe((v, w) => object(v, { since: date, days: list((d, x) => object(d, { date, minutes: number(0, 1440) }, x), 60) }, w)),
    }, 'music');
    const at = past(p.at, now, 'music.at', 40 * DAY);
    if (state && at <= state.at) return state;
    const heard = [
      ...(p.playing ? [{ ...p.playing, playedAt: at }] : []),
      ...p.recent.map(r => ({ ...r, playedAt: past(r.playedAt, now, 'music.recent.playedAt') })),
      ...(state?.recent ?? []), // songs outside the library are only seen while they play, so keep them
    ].sort((a, b) => b.playedAt - a.playedAt);
    const recent = heard.filter((r, i) => heard.findIndex(x => same(x, r)) === i).slice(0, 10);
    return { at, playing: !!p.playing, recent, topArtists: p.topArtists, links: state?.links ?? {}, listened: tally(p.listened, state?.listened, localDate(now + DAY, 'UTC')), ...(state?.account && { account: state.account }) };
  },

  due: (state, { now }) => !!state && together(state, now).some(r => r.storeId && !(r.storeId in state.links)),
  async refresh(state, ctx) {
    const wanted = together(state, ctx.now).map(r => r.storeId).filter(Boolean);
    const links = Object.fromEntries(Object.entries(state.links).filter(([id]) => wanted.includes(id)));
    const missing = [...new Set(wanted.filter(id => !(id in links)))];
    const q = new URLSearchParams({ id: missing.join(','), entity: 'song', country: ctx.env.MUSIC_STOREFRONT || 'us' });
    const found = await grab(ctx, 'https://itunes.apple.com/lookup?' + q);
    if (!found) return state; // try again next time
    for (const id of missing) {
      const r = found.results?.find(x => String(x.trackId) === id);
      links[id] = r ? {
        artworkUrl: onlyFrom(String(r.artworkUrl100).replace('100x100', '600x600'), /\.mzstatic\.com$/),
        url: onlyFrom(r.trackViewUrl, /^(music|itunes)\.apple\.com$/),
      } : null;
    }
    return { ...state, links };
  },

  year: (state, year, { today }) => (state?.listened ? yearOf(state.listened.days, {
    year, today, since: state.listened.since, heard: localDate(state.at), round: minutes => Math.round(minutes / 6) / 10,
  }) : null),
  block(state, { now, today }) {
    if (!state || now - Math.max(state.at, state.account?.at ?? 0) > 7 * DAY) return null;
    const recent = together(state, now).map(r => ({
      track: r.track, artist: r.artist, album: r.album ?? '', playedAt: r.playedAt ? iso(r.playedAt) : null,
      artworkUrl: state.links[r.storeId]?.artworkUrl ?? null, url: state.links[r.storeId]?.url ?? null,
    }));
    if (!recent.length) return null;
    return { nowPlaying: state.playing && now - state.at < 10 * MINUTE, ...recent[0], recent, topArtists: state.topArtists, hours: hours(state.listened, today) };
  },
};
