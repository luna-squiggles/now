// Reads your own landed flights from Flighty for Mac. Strictly read-only: the
// database is copied to a private temporary folder, read there, and the copy deleted.
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const FLIGHTY = join(homedir(), 'Library/Containers/com.flightyapp.flighty/Data/Documents/MainFlightyDatabase.db');
const iso = s => new Date(s * 1000).toISOString();

// Only the columns named here are ever read: no tickets, seats, gates or booking references.
// Friends' flights live in the same tables, so both the owner and "my flight" are checked.
const MINE = `
  SELECT f.number, f.distance, f.equipmentModelName AS aircraft, l.name AS airline, l.iata AS airlineCode,
    coalesce(f.departureScheduleRunwayActual, f.departureScheduleGateActual) AS leftAt,
    coalesce(f.arrivalScheduleRunwayActual, f.arrivalScheduleGateActual) AS arrivedAt,
    f.arrivalScheduleGateActual AS gateAt, f.arrivalScheduleGateOriginal AS gatePlanned,
    f.lastKnownDepartureDate AS plannedLeave, f.lastKnownArrivalDate AS plannedArrive,
    d.iata AS dIata, d.icao AS dIcao, d.city AS dCity, d.countryCode AS dCountry, d.timeZoneIdentifier AS dZone,
    a.iata AS aIata, a.icao AS aIcao, a.city AS aCity, a.countryCode AS aCountry, a.timeZoneIdentifier AS aZone
  FROM UserFlight u
  JOIN Flight f ON f.id = u.flightId
  JOIN Airport d ON d.id = f.departureAirportId
  JOIN Airport a ON a.id = f.actualArrivalAirportId
  LEFT JOIN Airline l ON l.id = f.airlineId
  WHERE u.userId = (SELECT remoteId FROM User LIMIT 1) AND u.isMyFlight = 1 AND u.isRandom = 0
    AND u.deleted IS NULL AND f.deleted IS NULL AND f.isCancelled = 0
  ORDER BY f.lastKnownDepartureDate`;

export function readFlights(source = FLIGHTY) {
  const folder = mkdtempSync(join(tmpdir(), 'now-'));
  try {
    for (const end of ['', '-wal', '-shm']) if (existsSync(source + end)) copyFileSync(source + end, join(folder, 'f.db' + end));
    const db = new DatabaseSync(join(folder, 'f.db'));
    try {
      if (db.prepare('PRAGMA quick_check(1)').get().quick_check !== 'ok') throw new Error('Flighty was busy; try again');
      return db.prepare(MINE).all();
    } finally { db.close(); }
  } finally { rmSync(folder, { recursive: true, force: true }); }
}

/** Splits rows into landed flights and the one in the air. Everything else (upcoming) is dropped here. */
export function sort(rows, now, firstYear) {
  const secs = now / 1000, flights = [];
  let current = null;
  for (const r of rows) {
    const shared = {
      from: r.dIata || r.dIcao, fromCity: r.dCity, fromCountryCode: r.dCountry, fromTimezone: r.dZone,
      to: r.aIata || r.aIcao, toCity: r.aCity, toCountryCode: r.aCountry, toTimezone: r.aZone,
      airline: r.airline, number: r.airlineCode && r.number ? `${r.airlineCode} ${r.number}` : null, aircraft: r.aircraft || null, distanceKm: r.distance,
    };
    const left = r.leftAt ?? r.plannedLeave;
    // Old flights sometimes have no recorded landing: half a day after they were due counts as landed.
    const landed = r.arrivedAt ?? (r.plannedArrive < secs - 43200 ? r.plannedArrive : null);
    if (landed && landed <= secs && landed > left) {
      flights.push({
        ...shared, departedAt: iso(left), landedAt: iso(landed), durationMin: Math.round((landed - left) / 60),
        delayMin: r.gateAt && r.gatePlanned ? Math.round((r.gateAt - r.gatePlanned) / 60) : null,
      });
    } else if (!r.arrivedAt && r.leftAt && r.leftAt <= secs && r.plannedArrive > secs) {
      current = { ...shared, departedAt: iso(r.leftAt), arrivesAt: iso(r.plannedArrive) }; // has really taken off
    }
  }
  // One flight from before the first year shows where that year began.
  const start = flights.findIndex(f => f.landedAt >= `${firstYear}-01-01`);
  return { flights: start < 0 ? flights.slice(-1) : flights.slice(Math.max(0, start - 1)), current };
}
