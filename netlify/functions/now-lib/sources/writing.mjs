// Your newest post, from any blog's RSS or Atom feed. Title, link, date and the
// publication's name: the post itself is never kept.
import { readFeed } from '../rss.mjs';
import { HOUR, grab } from '../util.mjs';

const feedOf = env => { try { const u = new URL(env.WRITING_FEED); return u.protocol === 'https:' ? u.href : null; } catch { return null; } };

export function newestPost(xml) {
  const { title: publication, items } = readFeed(xml);
  const posts = items.map(({ tag, href }) => ({
    title: tag('title')?.slice(0, 200), url: tag('link') || href, at: Date.parse(tag('pubDate') ?? tag('published') ?? tag('updated')),
  })).filter(p => p.title && p.url.startsWith('https://') && !isNaN(p.at)).sort((a, b) => b.at - a.at);
  return posts[0] ? { ...posts[0], publication: publication?.slice(0, 100) ?? '' } : null;
}

export default {
  key: 'writing',
  due: (state, { now, env }) => !!feedOf(env) && (state?.feed !== feedOf(env) || now - state.triedAt > HOUR),
  async refresh(state, ctx) {
    const feed = feedOf(ctx.env), xml = await grab(ctx, feed, 'text');
    return { feed, triedAt: ctx.now, post: (xml && newestPost(xml)) || (state?.feed === feed ? state.post : null) };
  },
  block: (state, { now, env }) => (state?.post && state.feed === feedOf(env) && state.post.at <= now
    ? { title: state.post.title, url: state.post.url, publishedOn: new Date(state.post.at).toISOString().slice(0, 10), publication: state.post.publication } : null),
};
