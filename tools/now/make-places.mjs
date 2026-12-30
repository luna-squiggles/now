// Writes two files in netlify/functions/now-lib:
//   cities.json  { "GB": { "london": [51.5, -0.1] } }, from GeoNames cities15000 (geonames.org, CC BY 4.0: credit it)
//   places.json  which sea or country each half-degree square is in, from Natural Earth (public domain)
// Run: curl -LO https://download.geonames.org/export/dump/cities15000.zip && unzip cities15000.zip
//      curl -LO https://download.geonames.org/export/dump/alternateNamesV2.zip
//      unzip -p alternateNamesV2.zip alternateNamesV2.txt | awk -F'\t' '$3=="en" && $8!="1"{print $2"\t"$4}' > english.txt
//      for f in ne_10m_geography_marine_polys ne_50m_admin_0_countries; do
//        curl -LO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/$f.geojson; done
//      node tools/now/make-places.mjs <the folder they're in>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); // as in centre.mjs
const read = name => readFileSync(join(process.argv[2], name), 'utf8');
const save = (name, text) => { writeFileSync(new URL(`../../netlify/functions/now-lib/${name}`, import.meta.url), text + '\n'); console.log(name, Math.round(text.length / 1024), 'KB'); };

// Cities: biggest first, so the bigger of two with one name wins. Their English names ("Munich" for
// "München", "New York" for "New York City") come second and never replace a city's own name.
const english = Map.groupBy(read('english.txt').trim().split('\n').map(l => l.split('\t')), ([id]) => id);
const rows = read('cities15000.txt').trim().split('\n').map(l => l.split('\t'))
  .map(c => ({ names: [c[1], c[2]], others: (english.get(c[0]) ?? []).map(e => e[1]), at: [+c[4], +c[5]].map(n => Math.round(n * 10) / 10), country: c[8], people: +c[14] }))
  .sort((a, b) => b.people - a.people);
const cities = {};
const put = (row, name) => { const key = plain(name); if (key) (cities[row.country] ??= {})[key] ??= row.at; };
for (const r of rows) r.names.forEach(n => put(r, n));
for (const r of rows) r.others.forEach(n => put(r, n));
save('cities.json', '{\n' + Object.entries(cities).sort().map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n') + '\n}');

// The grid: for each row of squares, find where its middle line crosses each outline.
const W = 720, H = 360, grid = Array.from({ length: H }, () => Array(W).fill(null));
function fill(geometry, name) {
  for (const polygon of geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates) for (let y = 0; y < H; y++) {
    const lat = 89.75 - y / 2, cuts = [];
    for (const ring of polygon) for (let i = 1; i < ring.length; i++) {
      const [x1, y1] = ring[i - 1], [x2, y2] = ring[i];
      if (y1 > lat !== y2 > lat) cuts.push(x1 + (lat - y1) / (y2 - y1) * (x2 - x1));
    }
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) for (let x = Math.max(0, Math.ceil((cuts[i] + 179.75) * 2)); x < W && x / 2 - 179.75 < cuts[i + 1]; x++) grid[y][x] = name;
  }
}
const title = s => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\s)\p{L}/gu, c => c.toUpperCase()) : s);
const features = name => JSON.parse(read(name)).features;
// The English name, except that it folds the two halves of the Atlantic and Pacific into one.
const called = p => title((p.featurecla === 'ocean' && p.name) || p.name_en || p.name);
const kinds = ['ocean', 'sea', 'bay', 'gulf', 'strait', 'channel', 'sound'];
features('ne_10m_geography_marine_polys.geojson').filter(f => kinds.includes(f.properties.featurecla) && (f.properties.name_en || f.properties.name))
  .sort((a, b) => a.properties.scalerank - b.properties.scalerank).forEach(f => fill(f.geometry, called(f.properties)));
for (const f of features('ne_50m_admin_0_countries.geojson')) if (/^[A-Z]{2}$/.test(f.properties.ISO_A2_EH)) fill(f.geometry, f.properties.ISO_A2_EH);
while (grid.some(r => r.includes(null))) { // squares the outlines miss take a neighbour's name
  const was = grid.map(r => [...r]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) grid[y][x] ??= was[y][(x + 1) % W] ?? was[y][(x + W - 1) % W] ?? was[y - 1]?.[x] ?? was[y + 1]?.[x] ?? null;
}
const names = [...new Set(grid.flat())].sort(), id = new Map(names.map((n, i) => [n, i]));
const runs = row => row.reduce((out, n) => { if (out.at(-1)?.[0] === id.get(n)) out.at(-1)[1]++; else out.push([id.get(n), 1]); return out; }, []);
save('places.json', `{"names":${JSON.stringify(names)},\n"rows":[\n${grid.map(r => JSON.stringify(runs(r))).join(',\n')}\n]}`);
