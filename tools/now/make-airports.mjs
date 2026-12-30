// Writes netlify/functions/now-lib/airports.json: { "LHR": [51.47, -0.46], ... }
// From OurAirports (ourairports.com/data), which is in the public domain.
// Run: curl -LO https://davidmegginson.github.io/ourairports-data/airports.csv
//      node tools/now/make-airports.mjs airports.csv
import { readFileSync, writeFileSync } from 'node:fs';

const cells = line => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map(m => m[1].replace(/^"|"$/g, ''));
const [head, ...lines] = readFileSync(process.argv[2], 'utf8').trim().split(/\r?\n/);
const at = Object.fromEntries(cells(head).map((name, i) => [name, i]));
const size = { large_airport: 3, medium_airport: 2, small_airport: 1 };
const best = new Map();
for (const line of lines) {
  const c = cells(line), iata = c[at.iata_code], rank = (size[c[at.type]] ?? 0) + (c[at.scheduled_service] === 'yes' ? 10 : 0);
  if (!/^[A-Z]{3}$/.test(iata) || rank < 3 || rank <= (best.get(iata)?.rank ?? 0)) continue; // big, or with airline flights
  best.set(iata, { rank, position: [Number(c[at.latitude_deg]), Number(c[at.longitude_deg])].map(n => Math.round(n * 100) / 100) });
}
const out = Object.fromEntries([...best].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, v.position]));
writeFileSync(new URL('../../netlify/functions/now-lib/airports.json', import.meta.url), JSON.stringify(out).replaceAll('],', '],\n') + '\n');
console.log(Object.keys(out).length, 'airports');
