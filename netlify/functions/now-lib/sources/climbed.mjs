// Floors climbed per day, from the phone's Health data, as a height and a mountain.
import { acceptDays, sums, yearOfState } from '../daily.mjs';
import { PEAKS } from '../peaks.mjs';
import { DAY } from '../util.mjs';

// iPhone's Health app: "A flight of stairs is counted as approximately 3 metres (10 feet)
// of elevation gain". So this is an estimate, to the nearest floor.
const METRES = 3;

/** The mountain nearest in height, or null below the smallest. */
export const nearest = metres => (metres >= PEAKS[0].metres
  ? PEAKS.reduce((best, p) => (Math.abs(p.metres - metres) < Math.abs(best.metres - metres) ? p : best)) : null);

export default {
  key: 'climbed',
  accept: acceptDays({ key: 'climbed', field: 'floors', max: 3000 }),
  // Days without stairs aren't sent, so if steps go further back, this was being counted then too.
  year(state, year, { today, states }) {
    const found = yearOfState(state, 'floors', year, today, Object.keys(states.steps?.days ?? {}).sort()[0]);
    if (!found) return null;
    const total = found.total * METRES;
    return { ...found, total, months: found.months.map(n => n && n * METRES), floors: found.total, peak: nearest(total) };
  },
  block(state, { now }) {
    if (!state || now - state.asOf > 3 * DAY) return null;
    const { month, year } = sums(state, 'floors', now), up = n => (n === null ? null : n * METRES);
    return { floors: { month, year }, metres: { month: up(month), year: up(year) }, peak: nearest(up(year) ?? 0) };
  },
};
