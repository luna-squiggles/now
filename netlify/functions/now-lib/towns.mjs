// Town names: one spelling for comparing them, and nothing finer than a town.
import cities from './cities.json' with { type: 'json' };

export { cities };
export const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** The town a place name belongs to, or '' if there isn't one in the table. Phones name parts of a city
    ("Camden, London") and villages: finer than this page ever says, so the first becomes its city and the second only its country. */
export function town(countryCode, name) {
  const parts = String(name ?? '').split(',').map(s => s.trim()).filter(Boolean), listed = s => !!cities[countryCode]?.[plain(s)];
  if (countryCode === 'GB' && parts.some(s => plain(s) === 'city of westminster')) return 'London';
  if (parts.length > 1 && listed(parts.at(-1))) return parts.at(-1);
  return parts[0] && listed(parts[0]) ? parts[0] : '';
}
