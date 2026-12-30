// GitHub contributions: how many each day, and nothing else.
//
// Without a token this reads the contribution graph that's on every public profile. It
// includes private work, as counts only, if you've turned that on in your profile. With
// GITHUB_TOKEN it asks GitHub's API for the same calendar, which is less likely to change.
import { DAY, HOUR, addDays, grab } from '../util.mjs';

const user = env => (/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(env.GITHUB_USERNAME ?? '') ? env.GITHUB_USERNAME : null);

/** -> { 'YYYY-MM-DD': count }, or null if the page isn't in the shape expected. */
export function readGraph(html) {
  const dates = new Map(), days = {};
  for (const [tag] of html.matchAll(/<td\b[^>]*data-date=[^>]*>/g)) dates.set(tag.match(/\bid="([\w-]+)"/)?.[1], tag.match(/data-date="(\d{4}-\d\d-\d\d)"/)?.[1]);
  for (const [, id, n] of html.matchAll(/<tool-tip\b[^>]*\bfor="([\w-]+)"[^>]*>\s*(No|[\d,]+) contributions?\b/g)) {
    if (dates.get(id)) days[dates.get(id)] = n === 'No' ? 0 : Number(n.replaceAll(',', ''));
  }
  return Object.keys(days).length >= 300 ? days : null; // a year's worth, or something is wrong
}

async function fromApi(ctx, login) {
  const query = 'query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}';
  const r = await grab(ctx, 'https://api.github.com/graphql', 'json', {
    method: 'POST', body: JSON.stringify({ query, variables: { login } }), headers: { authorization: `Bearer ${ctx.env.GITHUB_TOKEN}` },
  });
  const weeks = r?.data?.user?.contributionsCollection?.contributionCalendar?.weeks;
  return weeks ? Object.fromEntries(weeks.flatMap(w => w.contributionDays).map(d => [d.date, d.contributionCount])) : null;
}

export default {
  key: 'code',
  version: 1,
  due: (state, { now, env }) => !!user(env) && (state?.user !== user(env) || now - state.triedAt > HOUR),
  async refresh(state, ctx) {
    const login = user(ctx.env);
    const html = ctx.env.GITHUB_TOKEN ? null : await grab(ctx, `https://github.com/users/${login}/contributions`, 'text');
    const days = ctx.env.GITHUB_TOKEN ? await fromApi(ctx, login) : html && readGraph(html);
    return days ? { user: login, triedAt: ctx.now, at: ctx.now, days } : { ...(state?.user === login ? state : { user: login }), triedAt: ctx.now };
  },
  block(state, { now, env, today }) {
    if (!state?.days || state.user !== user(env) || now - state.at > 3 * DAY) return null;
    const since = from => Object.entries(state.days).filter(([d]) => d >= from && d <= today).sort();
    const sum = from => since(from).reduce((t, [, n]) => t + n, 0);
    const week = addDays(today, -6);
    return { week: sum(week), month: sum(today.slice(0, 8) + '01'), year: sum(today.slice(0, 5) + '01-01'), days: since(week).map(([date, count]) => ({ date, count })) };
  },
};
