// How many browser tabs are open. One number, and only while it's fresh.
import { DAY, HOUR, instant, localDate, maybe, number, object, past, zone } from '../util.mjs';

export default {
  key: 'tabs',
  accept(payload, state, { now }) {
    const p = object(payload, { at: instant, timezone: zone, open: maybe(number(0, 100000, true)) }, 'tabs');
    const at = past(p.at, now, 'tabs.at', DAY);
    return state && at <= state.at ? state : { ...p, at };
  },
  // The computer reports every ten minutes, so after two hours it's asleep or off.
  block: (state, { now }) => (state?.open != null && now - state.at < 2 * HOUR ? { open: state.open, updatedAt: localDate(state.at, state.timezone) } : null),
};
