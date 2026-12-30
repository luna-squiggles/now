// Films from a Letterboxd member's public RSS feed. Films stay stored once seen, so
// the year's count doesn't fall as old entries drop off the end of the feed.
import { HOUR, date, grab, list, maybe, number, object, text } from '../util.mjs';

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = s => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, e) =>
  (e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : entities[e] ?? all));

/** Diary entries in a feed: lists, and reviews with no watched date, are left out. */
export function readFeed(xml) {
  const films = [];
  // The description holds the poster and any review. Only the poster's address is taken from
  // it; the review itself is dropped here, as it can say more than its writer meant to publish.
  const posters = [];
  const bare = xml.replace(/<description>([\s\S]*?)<\/description>/g, (_, d) =>
    `<poster>${posters.push(d.match(/<img src="(https:\/\/a\.ltrbxd\.com\/[^"\s<>]+)"/)?.[1] ?? '') - 1}</poster>`);
  for (const [, item] of bare.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const tag = name => { const m = item.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`)); return m && decode(m[1].replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '')).trim(); };
    const id = tag('guid')?.match(/^letterboxd-(?:watch|review)-(\d+)$/)?.[1];
    const title = tag('letterboxd:filmTitle'), watchedOn = tag('letterboxd:watchedDate');
    if (!id || !title || !/^\d{4}-\d\d-\d\d$/.test(watchedOn ?? '')) continue;
    const poster = posters[tag('poster')];
    const link = tag('link');
    films.push({
      id, title: title.slice(0, 200), watchedOn, year: Number(tag('letterboxd:filmYear')) || null, rating: Number(tag('letterboxd:memberRating')) || null,
      url: /^https:\/\/(letterboxd\.com|boxd\.it)\//.test(link ?? '') ? link : null,
      posterUrl: poster && !poster.includes('empty-poster') ? decode(poster) : null,
      posted: Date.parse(tag('pubDate')) || 0,
    });
  }
  return films;
}

export function merge(stored, feed) {
  if (!feed.length) return stored;
  const oldest = Math.min(...feed.map(f => f.posted)), ids = new Set(feed.map(f => f.id));
  // Recent enough to be in the feed but not there: deleted on Letterboxd.
  const kept = stored.filter(f => !ids.has(f.id) && !(f.posted > oldest));
  const all = [...feed, ...kept];
  const key = f => `${f.title}|${f.year}|${f.watchedOn}`; // a watch and its review are one viewing
  return all.filter((f, i) => all.findIndex(x => key(x) === key(f)) === i);
}

const username = env => (/^\w{1,40}$/.test(env.LETTERBOXD_USERNAME ?? '') ? env.LETTERBOXD_USERNAME : null);

export default {
  key: 'films',

  // By hand, for anyone without Letterboxd: the whole list each time.
  accept: (payload, state) => ({
    ...state,
    hand: list((v, w) => object(v, { title: text(200), year: maybe(number(1870, 2200, true)), watchedOn: date, rating: maybe(number(0.5, 5)) }, w), 1000)(payload, 'films'),
  }),

  due: (state, { now, env }) => !!username(env) && (state?.user !== username(env) || now - state.triedAt > HOUR),
  async refresh(state, ctx) {
    const user = username(ctx.env);
    const old = state?.user === user ? state.films : [];
    const xml = await grab(ctx, `https://letterboxd.com/${user.toLowerCase()}/rss/`, 'text');
    const good = xml?.includes('<rss');
    return { ...state, user, triedAt: ctx.now, okAt: good ? ctx.now : state?.okAt ?? null, films: good ? merge(old, readFeed(xml)) : old };
  },

  block(state, { now, env, today }) {
    const films = [...(username(env) && state?.user === username(env) ? state.films : []), ...(state?.hand ?? [])]
      .filter(f => f.watchedOn <= today).sort((a, b) => (a.watchedOn < b.watchedOn ? 1 : a.watchedOn > b.watchedOn ? -1 : (b.posted ?? 0) - (a.posted ?? 0)));
    if (!films.length) return null;
    return {
      recent: films.slice(0, 10).map(f => ({ ...f, posterUrl: env.NOW_FILM_POSTERS === 'on' ? f.posterUrl : null })),
      yearCount: films.filter(f => f.watchedOn.startsWith(today.slice(0, 4))).length,
    };
  },
};
