// Flights. Landed ones are kept; one in the air can be shown while it lasts.
// A flight that hasn't left yet is refused here, so the server never holds it.
import served from '../served.json' with { type: 'json' };
import { Bad, HOUR, code, instant, iso, list, localDate, match, maybe, number, object, text, zone } from '../util.mjs';

const airport = match(/^[A-Z0-9]{3,4}$/, 'an airport code');
const common = {
  from: airport, fromCity: text(80), fromCountryCode: code, fromTimezone: zone,
  to: airport, toCity: text(80), toCountryCode: code, toTimezone: zone,
  airline: maybe(text(80)), number: maybe(text(12)), aircraft: maybe(text(80)), distanceKm: number(0, 20100), departedAt: instant,
};
export const inAirAllowed = env => env.NOW_SHOW_IN_AIR === 'on';

/** Some airports are listed under the village they're in. This puts back the place they serve. */
export const serving = state => {
  const name = f => ({ ...f, fromCity: served[f.from] ?? f.fromCity, toCity: served[f.to] ?? f.toCity });
  return state && { ...state, flights: state.flights.map(name), current: state.current && name(state.current) };
};

export default {
  key: 'flights',

  // The whole history each time, so a flight deleted in the app goes from here too.
  accept(payload, state, { now, env }) {
    const p = object(payload, {
      flights: list((v, w) => object(v, { ...common, landedAt: instant, durationMin: number(0, 1500), delayMin: maybe(number(-600, 6000)) }, w), 1000),
      current: maybe((v, w) => object(v, { ...common, arrivesAt: instant }, w)),
    }, 'flights');
    for (const f of p.flights) {
      if (f.landedAt > now) throw new Bad('flights: one of these has not landed');
      if (f.landedAt <= f.departedAt) throw new Bad('flights: one of these lands before it leaves');
    }
    const c = p.current;
    if (c && (c.departedAt > now || c.arrivesAt - c.departedAt > 22 * HOUR)) throw new Bad('flights.current: not in the air');
    if (!p.flights.length && state?.flights.length) throw new Bad('flights: an empty list would wipe the history');
    return { flights: p.flights, current: c && inAirAllowed(env) && c.arrivesAt > now ? c : null };
  },

  block(state, { now, env }) {
    if (!state) return null;
    const landed = [...state.flights].sort((a, b) => b.landedAt - a.landedAt)
      .map(f => ({ ...f, airline: f.airline ?? '', number: f.number ?? '', aircraft: f.aircraft ?? '', date: localDate(f.landedAt, f.toTimezone) }));
    const c = state.current;
    const flying = c && inAirAllowed(env) && c.departedAt <= now && now < c.arrivesAt;
    if (!landed.length && !flying) return null;
    return {
      current: flying ? { ...c, airline: c.airline ?? '', number: c.number ?? '', aircraft: c.aircraft ?? '', departedAt: iso(c.departedAt), arrivesAt: iso(c.arrivesAt) } : null,
      latest: landed[0] ?? null, recent: landed.slice(0, 5),
    };
  },
};
