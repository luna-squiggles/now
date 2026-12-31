// Words dictated with Wispr Flow. Counts per day: never what was said.
import { acceptDays, sums, yearOfState } from '../daily.mjs';
import { DAY } from '../util.mjs';

export default {
  key: 'dictated',
  accept: acceptDays({ key: 'dictated', field: 'words', max: 200000, since: true, grows: true }),
  year: (state, year, { today }) => yearOfState(state, 'words', year, today),
  block(state, { now }) {
    if (!state || now - state.asOf > 7 * DAY) return null;
    const { since, ...words } = sums(state, 'words', now);
    return { words, since };
  },
};
