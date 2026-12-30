// Floors climbed per day, from the phone's Health data, as a height and a mountain.
import { acceptDays, sums } from '../daily.mjs';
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
  block(state, { now }) {
    if (!state || now - state.asOf > 3 * DAY) return null;
    const { month, year } = sums(state, 'floors', now), up = n => (n === null ? null : n * METRES);
    return { floors: { month, year }, metres: { month: up(month), year: up(year) }, peak: nearest(up(year) ?? 0) };
  },
};
