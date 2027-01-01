// Films from a Letterboxd member's public RSS feed. Films stay stored once seen, so
// the year's count doesn't fall as old entries drop off the end of the feed.
import { yearOf } from '../daily.mjs';
import { decode, readFeed } from '../rss.mjs';
import { MINUTE, date, grab, list, maybe, number, object, text } from '../util.mjs';

/** Diary entries in a feed: lists, and reviews with no watched date, are left out. */
export function readFilms(xml) {
  const films = [];
  // Only the poster's address is taken from a review; the words are dropped unread.
  const poster = text => decode(text.match(/<img src="(https:\/\/a\.ltrbxd\.com\/[^"\s<>]+)"/)?.[1] ?? '');
  for (const { tag, note } of readFeed(xml, poster).items) {
    const id = tag('guid')?.match(/^letterboxd-(?:watch|review)-(\d+)$/)?.[1];
    const title = tag('letterboxd:filmTitle'), watchedOn = tag('letterboxd:watchedDate'), link = tag('link');
    if (!id || !title || !/^\d{4}-\d\d-\d\d$/.test(watchedOn ?? '')) continue;
    films.push({
      id, title: title.slice(0, 200), watchedOn, year: Number(tag('letterboxd:filmYear')) || null, rating: Number(tag('letterboxd:memberRating')) || null,
      url: /^https:\/\/(letterboxd\.com|boxd\.it)\//.test(link ?? '') ? link : null,
      posterUrl: note && !note.includes('empty-poster') ? note : null,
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

const known = (state, env) => [...(username(env) && state?.user === username(env) ? state.films : []), ...(state?.hand ?? [])];

export default {
  key: 'films',
  version: 1,

  // By hand, for anyone without Letterboxd: the whole list each time.
  accept: (payload, state) => ({
    ...state,
    hand: list((v, w) => object(v, { title: text(200), year: maybe(number(1870, 2200, true)), watchedOn: date, rating: maybe(number(0.5, 5)) }, w), 1000)(payload, 'films'),
  }),

  due: (state, { now, env }) => !!username(env) && (state?.user !== username(env) || now - state.triedAt > 15 * MINUTE),
  async refresh(state, ctx) {
    const user = username(ctx.env);
    const old = state?.user === user ? state.films : [];
    const xml = await grab(ctx, `https://letterboxd.com/${user.toLowerCase()}/rss/`, 'text');
    const good = xml?.includes('<rss');
    return { ...state, user, triedAt: ctx.now, okAt: good ? ctx.now : state?.okAt ?? null, films: good ? merge(old, readFilms(xml)) : old };
  },

  // Counting began with the first film logged, or the first one watched if it was added later.
  year(state, year, { env, today }) {
    const mine = known(state, env), days = {};
    for (const f of mine) days[f.watchedOn] = (days[f.watchedOn] ?? 0) + 1;
    const since = mine.flatMap(f => [f.watchedOn, ...(f.posted ? [new Date(f.posted).toISOString().slice(0, 10)] : [])]).sort()[0];
    return since ? yearOf(days, { year, today, since: state.hand?.length ? since.slice(0, 4) + '-01-01' : since }) : null;
  },

  block(state, { now, env, today }) {
    const films = known(state, env)
      .filter(f => f.watchedOn <= today).sort((a, b) => (a.watchedOn < b.watchedOn ? 1 : a.watchedOn > b.watchedOn ? -1 : (b.posted ?? 0) - (a.posted ?? 0)));
    if (!films.length) return null;
    return {
      recent: films.slice(0, 10).map(f => ({ ...f, posterUrl: env.NOW_FILM_POSTERS === 'on' ? f.posterUrl : null })),
      yearCount: films.filter(f => f.watchedOn.startsWith(today.slice(0, 4))).length,
    };
  },
};
