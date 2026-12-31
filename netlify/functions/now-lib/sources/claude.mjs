// Messages typed to Claude Code on your computer. Counts per day: never what they said.
import { acceptDays, sums, yearOfState } from '../daily.mjs';
import { DAY } from '../util.mjs';

export default {
  key: 'claude',
  accept: acceptDays({ key: 'claude', field: 'messages', max: 10000, since: true, grows: true }),
  year: (state, year, { today }) => yearOfState(state, 'messages', year, today),
  block(state, { now }) {
    if (!state || now - state.asOf > 7 * DAY) return null;
    const { since, ...messages } = sums(state, 'messages', now);
    return { messages, since };
  },
};
