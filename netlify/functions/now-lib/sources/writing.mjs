// Your newest post, from any blog's RSS or Atom feed, and how many words you've published.
// Title, link, date and the publication's name are kept, and one number for each post.
// The posts themselves never are.
import { yearOf } from '../daily.mjs';
import { countWords, decode, readFeed } from '../rss.mjs';
import { MINUTE, grab } from '../util.mjs';

const feedOf = env => { try { const u = new URL(env.WRITING_FEED); return u.protocol === 'https:' ? u.href : null; } catch { return null; } };

export function readPosts(xml) {
  const { title: publication, items } = readFeed(xml, (text, tag) => (tag.startsWith('content') ? countWords(text) : undefined));
  const posts = items.map(({ tag, href, note }) => ({
    title: tag('title')?.slice(0, 200), url: tag('link') || href, at: Date.parse(tag('pubDate') ?? tag('published') ?? tag('updated')), words: note ?? null,
  })).filter(p => p.title && p.url.startsWith('https://') && !isNaN(p.at)).sort((a, b) => b.at - a.at);
  return { publication: publication?.slice(0, 100) ?? '', posts };
}

/** Whether the site's own map of itself lists no posts beyond the ones in the feed. */
export function isWholeBlog(sitemap, posts) {
  const bare = u => u.split(/[?#]/)[0].replace(/\/$/, ''), folder = u => bare(u).replace(/[^/]*$/, '');
  const listed = new Set([...sitemap.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map(m => bare(decode(m[1]))));
  const have = new Set(posts.map(p => bare(p.url))), folders = new Set([...have].map(folder));
  return [...have].every(u => listed.has(u)) && [...listed].every(u => !folders.has(folder(u)) || have.has(u));
}

/** { from, posts: { <time published>: words } }. Every post since `from` is in it. */
async function count(posts, old, ctx, feed) {
  const oldest = posts.at(-1).at, year = Date.parse(ctx.today.slice(0, 5) + '01-01');
  const kept = Object.fromEntries(Object.entries(old?.posts ?? {}).filter(([at]) => +at < oldest));
  let from = oldest;
  if (old && (old.from <= oldest) && Object.keys(old.posts).some(at => +at >= oldest)) from = old.from; // feeds drop old posts; nothing was missed between
  if (from > year) {
    const map = await grab(ctx, new URL('/sitemap.xml', feed).href, 'text');
    if (map && isWholeBlog(map, posts)) from = 0;
    else console.error(`now: writing: the sitemap ${map ? 'lists posts the feed leaves out' : 'could not be read'}, so the year's words can't be counted`);
  }
  return { from, posts: { ...kept, ...Object.fromEntries(posts.map(p => [p.at, p.words])) } };
}

function words(counted, today, now) {
  if (!counted) return null;
  const sum = first => {
    const start = Date.parse(first), inside = Object.entries(counted.posts).filter(([at]) => +at >= start && +at <= now).map(([, w]) => w);
    return counted.from > start || inside.includes(null) ? null : inside.reduce((a, b) => a + b, 0); // all of them, or no number
  };
  const month = sum(today.slice(0, 8) + '01'), year = sum(today.slice(0, 5) + '01-01');
  return month === null && year === null ? null : { month, year };
}

export default {
  key: 'writing',
  version: 2,
  due: (state, { now, env }) => !!feedOf(env) && (state?.feed !== feedOf(env) || now - state.triedAt > 15 * MINUTE),
  async refresh(state, ctx) {
    const feed = feedOf(ctx.env), old = state?.feed === feed ? state : null, xml = await grab(ctx, feed, 'text');
    const { publication, posts } = xml ? readPosts(xml) : { posts: [] };
    if (!posts.length) return { feed, triedAt: ctx.now, post: old?.post ?? null, counted: old?.counted ?? null };
    const { words: _, ...newest } = posts[0];
    return { feed, triedAt: ctx.now, post: { ...newest, publication }, counted: await count(posts, old?.counted, ctx, feed) };
  },
  year(state, year, { now, env, today }) {
    if (!state?.counted || state.feed !== feedOf(env)) return null;
    const days = {}; let posts = 0;
    for (const [at, n] of Object.entries(state.counted.posts)) {
      const day = new Date(+at).toISOString().slice(0, 10);
      if (+at > now || day > today || !day.startsWith(`${year}-`)) continue;
      if (n === null) return null; // a post that can't be counted, so there's no honest total
      days[day] = (days[day] ?? 0) + n;
      posts++;
    }
    const found = yearOf(days, { year, today, since: state.counted.from ? new Date(state.counted.from).toISOString().slice(0, 10) : null });
    return found && { ...found, posts };
  },
  block: (state, { now, env, today }) => (state?.post && state.feed === feedOf(env) && state.post.at <= now ? {
    title: state.post.title, url: state.post.url, publishedOn: new Date(state.post.at).toISOString().slice(0, 10), publication: state.post.publication,
    words: words(state.counted, today, now),
  } : null),
};
