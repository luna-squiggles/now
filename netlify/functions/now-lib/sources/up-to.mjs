// The line you write yourself.
import { list, maybe, object, text } from '../util.mjs';

export default {
  key: 'upTo',
  accept(payload, state, { today }) {
    const p = object(payload, { text: text(280), items: maybe(list(text(120), 10)) }, 'upTo');
    const next = { text: p.text, items: p.items ?? [] };
    if (state && state.text === next.text && JSON.stringify(state.items) === JSON.stringify(next.items)) return state;
    return { ...next, updatedAt: today };
  },
  block: state => state,
};
