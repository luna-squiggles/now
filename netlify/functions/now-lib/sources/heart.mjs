// Heart rate from a watch, through the phone's Health data: the latest reading, and each year's highest.
// The phone sends only those numbers. The page gets no times, and the latest only while it's recent.
import { Bad, DAY, HOUR, instant, list, maybe, number, object, past } from '../util.mjs';

const FRESH = 3 * HOUR, bpm = number(20, 250, true);

export default {
  key: 'heart',
  accept(payload, state, { now }) {
    const p = object(payload, {
      at: instant, latest: maybe((v, w) => object(v, { at: instant, bpm }, w)),
      peaks: list((v, w) => object(v, { year: number(2000, 2100, true), bpm }, w), 5),
    }, 'heart');
    const at = past(p.at, now, 'heart.at', 40 * DAY);
    if (p.peaks.some(y => y.year > new Date(now + DAY).getUTCFullYear())) throw new Bad('heart.peaks: a year in the future');
    if (state && at <= state.at) return state;
    const latest = p.latest && { at: past(p.latest.at, now, 'heart.latest.at'), bpm: p.latest.bpm };
    return {
      at, latest: latest && !(latest.at < state?.latest?.at) ? latest : state?.latest ?? null,
      peaks: { ...state?.peaks, ...Object.fromEntries(p.peaks.map(y => [y.year, y.bpm])) },
    };
  },
  year: (state, year) => (state?.peaks[year] ? { peak: state.peaks[year] } : null),
  block: (state, { now }) => (state?.latest && now - state.latest.at < FRESH ? { now: state.latest.bpm } : null),
};
