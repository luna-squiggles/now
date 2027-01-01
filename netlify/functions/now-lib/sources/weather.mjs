// Weather for the current city, from Open-Meteo: no key, free for non-commercial
// sites, and must be credited on the page (CC BY 4.0). Only the city's name is sent.
import { HOUR, MINUTE, grab } from '../util.mjs';
import { extremes, rainyDays } from './past.mjs';

const SKY = {
  0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Freezing fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Light showers', 81: 'Showers', 82: 'Heavy showers',
  85: 'Snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with hail',
};
const keyOf = l => `${l.city}|${l.countryCode}`;

export default {
  key: 'weather',
  due: (state, { now, location }) => !!location?.city && (state?.place?.key !== keyOf(location) || now - state.triedAt > 30 * MINUTE),

  async refresh(state, ctx) {
    const { location, now } = ctx, key = keyOf(location);
    let place = state?.place?.key === key ? state.place : null;
    if (!place || place.latitude === undefined) {
      const q = new URLSearchParams({ name: location.city, count: 5, language: 'en', countryCode: location.countryCode });
      const found = (await grab(ctx, 'https://geocoding-api.open-meteo.com/v1/search?' + q))?.results?.find(r => r.country_code === location.countryCode);
      if (!found) return { place: { key }, triedAt: now };
      place = { key, latitude: found.latitude, longitude: found.longitude };
    }
    const q = new URLSearchParams({
      latitude: place.latitude, longitude: place.longitude, timezone: 'auto', forecast_days: 1,
      current: 'temperature_2m,apparent_temperature,weather_code,is_day', daily: 'temperature_2m_max,temperature_2m_min,sunrise,sunset',
    });
    const w = await grab(ctx, 'https://api.open-meteo.com/v1/forecast?' + q);
    const old = state?.place?.key === key ? { at: state.at, now: state.now } : {};
    if (!w?.current || !w.daily) return { place, triedAt: now, ...old }; // keep the last good reading until it's too old
    const c = w.current, d = w.daily, round = Math.round;
    return {
      place, triedAt: now, at: now,
      now: {
        tempC: round(c.temperature_2m), feelsLikeC: round(c.apparent_temperature), code: c.weather_code, summary: SKY[c.weather_code] ?? '',
        isDay: c.is_day === 1, highC: round(d.temperature_2m_max[0]), lowC: round(d.temperature_2m_min[0]),
        sunrise: d.sunrise[0].slice(11, 16), sunset: d.sunset[0].slice(11, 16),
      },
    };
  },

  /** The hottest and coldest day and the rainy ones, from what past.mjs has looked up. */
  year(_, year, { states, days, today }) {
    const found = extremes(states.past, days, year);
    return found && { ...found, rainyDays: rainyDays(states.past, days, year, today) };
  },

  block: (state, { now, location }) =>
    (location?.city && state?.now && state.place.key === keyOf(location) && now - state.at < 3 * HOUR ? state.now : null),
};
