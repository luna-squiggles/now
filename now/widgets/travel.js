/* ============================================================================================================
   HOW TO WRITE A WIDGET
   ============================================================================================================
   A widget is one block of glass on the page's grid, about one thing, for the year that's been picked.

     (window.NOW ||= []).push(now => {
       now.widget({
         id: 'steps',                        // lower case, one of a kind. The element gets the class w-steps
         shows: 'steps',                     // the entry in config.json's "cubes" that turns it on or off. Leave out for always on
         sizes: ['2x1', '2x2', '1x1'],       // every size it looks good at, favourite first. See SIZES
         read: c => c.totals.steps,          // what it has to say this year. Return null if nothing, and it isn't on the page
         draw(v, c) {                        // v is what read() returned. Return an element, or a list of them (null is skipped)
           c.paint((p, q) => { ... });       // ink to print under the glass. See PAINT
           return now.figure(now.n0(v.total), `steps ${c.when(v)}`);
         },
         css: `.w-steps[data-size="1x1"] .big { ... }`,   // start every rule with .w-<id>
         cases: { most: {...}, least: {...} },            // optional: other values for v, to preview the longest and shortest
         stain: 2,                           // optional: the glass colour it would like, 0 to 5. It gets another if a neighbour has it
         class: 'link',                      // optional: 'link' makes the whole block the target of the <a> inside it
         heading: "Where I've been",         // optional: printed over the grid if this widget comes first in it
       });
     });

   read() runs often, so keep it plain. draw() runs again whenever the year, the data or the number of columns changes.
   An error in either leaves that widget out and is logged; the rest of the page carries on.

   SIZES. '2x1' is two cells wide and one high. 1x1, 2x1, 1x2, 2x2, and 'fullx1' to 'fullx6', as wide as the grid.
   (And '3x1' to '5x2', only for a strip that leaves room for others beside it.)
   Cells are square. The grid has 6 columns from 1180px, 4 from 740px and 2 on phones. A cell is about 215px at 1440, 188 at 1280,
   171 at its smallest on 6 columns, 165 at 768, 174 at 390 and 139 at 320. Under 170 the page sets .tight on <html> and words get smaller.
   Sizes can differ by columns: { 6: ['fullx2'], 4: ['fullx2'], 2: ['fullx3'] }.
   The page picks the size, to leave no holes whichever widgets are missing. The more sizes you allow, the more often it can use your
   favourite. In a corner it may use 1x1 or 2x1 even if you left them out, so draw() must cope with both. (Never for a full-width one.)
   Only the widgets under "large" in config.json are ever 2x2 on the page, so also allow a smaller size.
   The order on the page is "widgets" in config.json. Those listed before "map" go above the map.

   c, WHAT draw() AND read() ARE TOLD
     c.year        '2026', the year that's been picked. c.current: is it this year?
     c.totals      that year's totals: c.totals.steps, .climbed, .music, .films, .meetings, .writing, .code, .dictated, .claude.
                   Each is null when nothing was counted. Fields are in BRIEF.md, "The data for round four". Not every field is always there.
     c.flights     that year's flights: count, distanceKm, hoursInAir, airports, months, longest ... or null
     c.Y           the rest of that year: elapsed, total (days in it), countries [{code, name, days}], days [{date, code, city, ahead}],
                   timeline, daysAtSea, known. A travel day counts for every country someone was in, so days can add up to more than the year:
                   never draw or word countries as parts of a whole
     c.data        everything, as it came. Only for this week, this month and right now. It's always about today, never the picked year
     c.when(T)     'in 2026', or 'since 12 October 2026' if T.since says it began partway. ALWAYS say this beside a total
     c.lately(b, total, get)   b is an old block such as c.data.dictated.words. Gives [[value, 'in January'], [value, 'this week']],
                   and [] for a past year. get reads one entry, such as v => v?.count, if they aren't plain numbers
   and in draw() only:
     c.size, c.w, c.h, c.cols, c.phone     '2x1', 2, 1, 6, false
     c.paint(fn)   print something. c.glass(fn)   cut the glass to another shape

   PAINT. fn(p, q): q is the widget's box {x, y, w, h} in page pixels, so draw from q.x, q.y. It's clipped to the widget. To print beside
   an element of your own, use now.boxOf(element) for its box. Ink goes under the glass, which bends it near the edges.
     p.box(ink, x, y, w, h, radius, tone)    p.disc(ink, x, y, r, tone)    ink: now.SKY, now.SUN, now.LAND, or now.mark, the usual one.
     tone 0 to 1: under 1 prints as halftone dots. Inks overprint, so colours multiply.
     p.ink(ink, tone) gives a canvas 2D context set to that ink: use beginPath, arc, lineTo, fill, stroke.
     p.bare(x, y, w, h, radius) takes ink away.    now.chip(p, x, y, w, h, tone, ink) is a small rounded block on cleared paper.
     now.halftone(p, image, box, radius) prints a picture; now.photo(url) loads one (null until it's there, then draw() runs again).
   What a widget prints has to make sense in all three palettes, where the inks and marks change: check ?palette=1, 2 and 3.
   Give a picture that says something words don't an aria-label and role="img"; hide the rest from screen readers.

   GLASS. c.glass(q => ({ blocks: [{ x, y, w, h, r, tint }], joins: [{ x, y, w, h, r }], bevel, soft })) makes the widget one piece of glass
   cut to those blocks, in place of the rounded box. Here q is { x: 0, y: 0, w, h, r } and everything is in the widget's own pixels.
   Each block has a colour: tint is 0 to 5 for the palette's stains, or '#rrggbb'. joins are bridges without a colour of their own, which
   take it from the blocks beside them. r is the corner, soft (8) how much the notches are rounded. One piece takes up to 40 blocks and joins.
   For more, return pieces: [{ blocks, joins }, ...] in place of blocks and joins, such as one for each row.
   Two inks has no stains, so there blocks need telling apart by something printed. widgets/where.js does this.

   HELPERS, all on now
     el(tag, class, ...children)   figure(number, label, class = 'big')   el('p') with the number large and its label under it
     n0 (whole number), n1 (one decimal), many(3, 'film') -> '3 films', dist(km) -> '52,153 km' or miles, split('52,153 km') -> ['52,153', 'km'],
     span(minutes) -> '13 h 32 min', niceDay, inUTC(day, options), today(), isDay, dayOf, old(day) (more than two days ago), month(day), and(list), the(country)
     num(v), str(v, max), list(v): clean what comes from the data. It's untrusted: only ever put it in as text, never innerHTML
     safe(url, 'film' | 'music' | 'art' | 'poster') -> url or null, linked(text, url)
     widgets(c => [ ... ])   for a set that depends on the year, such as one for each country: return as many widgets as you need
   Classes the page already styles: .big (46px serif numbers; shrinks to fit its line), .next (26px), .figure, .sr (only read aloud).
   Words are inked by the page wherever the browser puts them, so CSS colour, opacity and background don't show. All text is one colour.

   TO PREVIEW, with the page served at /now/:
     /now/?sample&widget=steps              one widget at each of its sizes, then each of its cases. widget=steps,climb or widget=all too
     add &year=2027 for a year that's just begun, &palette=2 or 3, &words=textured, and make the window narrow for phones
   It lists any words too near an edge in the console, and counts them in <html data-clipped>.
   ============================================================================================================ */
(window.NOW ||= []).push(now => {
  const { el, num, list, str, n0, n1, figure, split, dist, SKY, SUN } = now;
  const EARTH = 40075, SANS = '"Familjen Grotesk", system-ui, sans-serif'; // km round the equator
  const picture = label => { const e = el('span', 'sr', label); e.setAttribute('role', 'img'); e.setAttribute('aria-label', label); return e; };
  const under = (f, gap = 14) => { const b = now.boxOf(f); return b.y + b.h + gap; }; // where the words above a picture end
  const rad = d => d * Math.PI / 180;
  const apart = r => { const a = rad(r.fromLat), b = rad(r.toLat), h = Math.sin((b - a) / 2) ** 2 + Math.cos(a) * Math.cos(b) * Math.sin(rad(r.toLon - r.fromLon) / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(h))); };
  /* A plane seen from above, nose at x, y, pointing along the angle a (0 is up). s is its wingspan */
  const plane = (g, x, y, s, a = 0) => {
    g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.beginPath();
    [[0, 0], [.075, .1], [.08, .34], [.5, .62], [.5, .72], [.08, .6], [.055, .86], [.2, .98], [.2, 1.05], [0, 1], [-.2, 1.05], [-.2, .98], [-.055, .86], [-.08, .6], [-.5, .72], [-.5, .62], [-.08, .34], [-.075, .1]].forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](...v));
    g.closePath(); g.fill(); g.restore();
  };

  /* Every flight takes off from the bottom of the box, in order of when you last flew that route, since routes only keep
     their last date. Its trail is as long as the flight was. */
  now.widget({
    id: 'flights', shows: 'flights', sizes: ['2x1', '1x2', '1x1'], stain: 2,
    read: c => num(c.flights?.count) ? c.flights : null,
    draw(F, c) {
      const legs = list(F.routes).filter(r => [r.fromLat, r.fromLon, r.toLat, r.toLon].every(Number.isFinite)).sort((a, b) => String(a.lastDate).localeCompare(String(b.lastDate))).flatMap(r => Array(Math.min(200, num(r.count) || 1)).fill(apart(r))), far = Math.max(1, ...legs), words = figure(n0(F.count), `${F.count === 1 ? 'flight' : 'flights'} ${c.when(F)}`), L = F.longest;
      c.paint((p, q) => {
        const n = legs.length, pad = c.phone ? 16 : 20; if (!n) return;
        const wide = c.w > 1, room = wide ? q.w * .55 : q.w - 2 * pad, lane = Math.min(room / n, 44), left = q.x + q.w - pad - lane * n, top = q.y + (wide ? pad : under(words) - q.y), base = q.y + q.h, s = Math.min(lane * 1.06, 30), low = s * 1.5;
        const trail = p.ink(now.mark, .5); legs.forEach((d, i) => { const x = left + lane * (i + .5), y = base - low - (base - top - low) * d / far, w = Math.max(1.5, s * .3); trail.beginPath(); trail.roundRect(x - w / 2, y + s * .9, w, base - y, w / 2); trail.fill(); });
        const g = p.ink(now.mark, 1); legs.forEach((d, i) => plane(g, left + lane * (i + .5), base - low - (base - top - low) * d / far, s));
      });
      const late = num(F.minutesLate);
      return [words, c.w > 1 && late ? figure(n0(late), `${late === 1 ? 'minute' : 'minutes'} late`, 'next') : null, L && num(L.distanceKm) ? picture(`The longest was ${str(L.fromCity, 40)} to ${str(L.toCity, 40)}, ${dist(L.distanceKm)}`) : null];
    },
    css: `.w-flights[data-size="2x1"] .figure{max-width:36%}`,
  });

  /* The year's distance, wound round the Earth: one loop of the line is once round the equator, and it stops where you have got to. */
  now.widget({
    id: 'distance', shows: 'flights', sizes: ['2x2', '2x1', '1x1'], stain: 0,
    read: c => num(c.flights?.distanceKm) ? c.flights : null,
    draw(F, c) {
      const [n, unit] = split(dist(F.distanceKm)), turns = F.distanceKm / EARTH, once = turns >= .95, words = figure(n, `${unit} flown ${c.when(F)}`);
      c.paint((p, q) => { const turns = Math.min(40, F.distanceKm / EARTH); // more loops than that wouldn't show
        const tall = c.h > 1, wide = c.w > 1, pad = c.phone ? 16 : 20;
        const R = tall ? q.w * .275 : wide ? q.h * .31 : Math.min(q.w * .25, (q.y + q.h - pad - under(words, 8)) * .46), cx = tall ? q.x + q.w / 2 : wide ? q.x + q.w - pad - R * 1.52 : q.x + q.w / 2, cy = tall ? q.y + q.h * .625 : wide ? q.y + q.h / 2 : q.y + q.h - pad - R;
        const tilt = -.36, out = R * 1.42, squash = .27, w = Math.max(2.5, Math.min(R * .075, R * .9 / turns)), step = Math.min(R * .3, R * 1.5 / Math.max(1, turns)), steps = Math.max(24, Math.ceil(turns * 90));
        const at = t => { const d = (t - turns / 2) * step, k = Math.sqrt(Math.max(.1, 1 - (d / (R * 1.25)) ** 2)), a = Math.PI * (.86 - 2 * t), x = Math.cos(a) * out * k, y = Math.sin(a) * out * k * squash + d; return [cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt), Math.sin(a)]; };
        const pts = Array.from({ length: steps + 1 }, (_, i) => at(turns * i / steps));
        const side = front => { const g = p.ink(now.mark, 1); g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); let on = false; for (let i = 0; i < pts.length; i++) { const here = pts[i][2] >= 0 === front; if (here || (on && i)) g[on ? 'lineTo' : 'moveTo'](pts[i][0], pts[i][1]); on = here; } g.stroke(); };
        side(false);
        p.bare(cx - R, cy - R, 2 * R, 2 * R, R); p.disc(SUN, cx, cy, R, 1);
        { const g = p.ink(now.mark, .3); g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); g.beginPath(); g.rect(cx - 2 * R, cy - 2 * R, 4 * R, 4 * R); g.moveTo(cx - R * .34 + R * 1.1, cy - R * .3); g.arc(cx - R * .34, cy - R * .3, R * 1.1, 0, 2 * Math.PI, true); g.fill('evenodd'); g.restore(); }
        { const g = p.x; g.save(); g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#000'; g.lineWidth = Math.max(1.4, R * .018); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); g.translate(cx, cy); g.rotate(tilt); // the lines of latitude and longitude, left bare
          for (const k of [.38, .78]) { g.beginPath(); g.ellipse(0, 0, R * k, R, 0, 0, 7); g.stroke(); }
          g.beginPath(); g.moveTo(0, -R); g.lineTo(0, R); g.stroke();
          for (const k of [-.64, -.34, 0, .34, .64]) { const m = Math.sqrt(1 - k * k) * R; g.beginPath(); g.ellipse(0, k * R, m, m * .2, 0, 0, Math.PI); g.stroke(); } g.restore(); }
        side(true);
        const [x, y] = pts.at(-1), [u, v] = pts.at(-2), a = Math.atan2(y - v, x - u), s = Math.max(16, R * .34); p.disc(now.mark, pts[0][0], pts[0][1], w * 1.25, 1); plane(p.ink(now.mark, 1), x + Math.cos(a) * s * .8, y + Math.sin(a) * s * .8, s, a + Math.PI / 2);
      });
      const round = once ? figure(n1(turns), `${n1(turns) === '1' ? 'time' : 'times'} round the Earth`, 'next') : figure(`${Math.max(1, Math.round(turns * 100))}%`, 'of the way round the Earth', 'next');
      return [words, c.w > 1 ? round : picture(round.textContent)];
    },
    css: `.w-distance[data-size="2x2"]{flex-direction:row;justify-content:space-between;align-items:flex-start}.w-distance[data-size="2x2"] .figure+.figure{padding-top:16px;max-width:38%}.w-distance[data-size="2x1"] .figure{max-width:52%}@media(max-width:619px){.w-distance[data-size="2x2"] .figure+.figure{padding-top:12px}}`,
    cases: { most: { count: 212, distanceKm: 512345, since: null }, least: { count: 1, distanceKm: 530, since: null } },
  });

  /* A cabin window for each whole day spent in the air. The last one's blind is up as far as the day had got. */
  now.widget({
    id: 'hours', shows: 'flights', sizes: ['1x1', '2x1'], stain: 5,
    read: c => num(c.flights?.hoursInAir) ? c.flights : null,
    draw(F, c) {
      const days = F.hoursInAir / 24, n = Math.min(60, Math.max(1, Math.ceil(days - .001))), hours = Math.round(F.hoursInAir), words = figure(n0(hours), `${hours === 1 ? 'hour' : 'hours'} in the air ${c.when(F)}`);
      c.paint((p, q) => {
        const pad = c.phone ? 16 : 20, wide = c.w > 1, X = wide ? q.x + q.w * .42 : q.x + pad, Y = wide ? q.y + pad : under(words), W = q.x + q.w - pad - X, H = q.y + q.h - pad - Y; let best = null;
        for (let cols = 1; cols <= n; cols++) { const rows = Math.ceil(n / cols), h = Math.min((H + 7) / rows - 7, ((W + 7) / cols - 7) / .7); if (!best || h > best.h) best = { cols, h }; }
        const h = best.h, w = h * .7, gapX = best.cols > 1 ? Math.min((W - best.cols * w) / (best.cols - 1), wide ? 16 : 99) : 0, rows = Math.ceil(n / best.cols), all = rows * h + (rows - 1) * 7, from = wide ? q.x + q.w - pad - best.cols * w - (best.cols - 1) * gapX : X;
        for (let i = 0; i < n; i++) {
          const x = from + i % best.cols * (w + gapX), y = q.y + q.h - pad - all + Math.floor(i / best.cols) * (h + 7), open = Math.min(1, days - i), f = Math.max(1.5, w * .1), g = p.x;
          p.bare(x, y, w, h, w * .44); p.box(now.mark, x, y, w, h, w * .44, 1); p.bare(x + f, y + f, w - 2 * f, h - 2 * f, w * .36);
          g.save(); g.beginPath(); g.roundRect(x + f, y + f, w - 2 * f, h - 2 * f, w * .36); g.clip(); const inH = h - 2 * f, sill = y + f + inH * (1 - open);
          p.box(SKY, x + f, sill, w - 2 * f, inH * open + 1, 0, 1); p.bare(x + w * .4, y + h * .5, w * .36, w * .36, w * .18);
          if (open < 1) { p.bare(x + f, y + f, w - 2 * f, inH * (1 - open), 0); p.box(now.mark, x + f, y + f, w - 2 * f, inH * (1 - open), 0, .4); p.box(now.mark, x + f, sill - Math.max(1.5, h * .035), w - 2 * f, Math.max(1.5, h * .035), 0, 1); }
          g.restore();
        }
      });
      const long = n1(days) === '1' ? 'day' : 'days';
      return [words, days < 1 ? null : c.w > 1 ? figure(n1(days), long, 'next') : picture(`${n1(days)} ${long}`)];
    },
    css: `.w-hours[data-size="2x1"] .figure{max-width:38%}`,
    cases: { most: { hoursInAir: 612, since: null }, least: { hoursInAir: 1.2, since: null } },
  });

  /* A departures board of everywhere you took off from or landed, busiest first. The letters are cut out of the flaps. */
  now.widget({
    id: 'airports', shows: 'flights', sizes: ['2x1', '1x2', '1x1'], stain: 1,
    read: c => num(c.flights?.airports) ? c.flights : null,
    draw(F, c) {
      const seen = new Map(), add = (code, city, n) => { code = str(code, 4); if (!code) return; const a = seen.get(code) || { code, city: str(city, 40) || code, n: 0 }; a.n += n; seen.set(code, a); };
      for (const r of list(F.routes)) { const n = num(r.count) || 1; add(r.from, r.fromCity, n); add(r.to, r.toCity, n); }
      const ports = [...seen.values()].sort((a, b) => b.n - a.n || a.code.localeCompare(b.code)), words = figure(n0(F.airports), `${F.airports === 1 ? 'airport' : 'airports'} ${c.when(F)}`);
      c.paint((p, q) => {
        if (!ports.length) return; const pad = c.phone ? 16 : 20, wide = c.w > 1, X = wide ? q.x + q.w * .39 : q.x + pad, W = q.x + q.w - pad - X, Y = wide ? q.y + pad : under(words), H = q.y + q.h - pad - Y;
        const slim = !wide && c.h === 1, cols = wide ? (ports.length > 12 ? 4 : ports.length < 4 ? 1 : 3) : 2, gap = wide ? 12 : 10, rows = Math.max(1, slim ? 2 : Math.min(Math.ceil(ports.length / cols), wide ? 5 : 7)), between = wide ? 10 : 8;
        const cw = Math.min((W - gap * (cols - 1)) / cols, wide ? 170 : 999), h = Math.min((H - between * (rows - 1)) / rows, cw * .7), left = q.x + q.w - pad - cols * cw - (cols - 1) * gap, top = wide ? q.y + (q.h - rows * h - (rows - 1) * between) / 2 : q.y + q.h - pad - rows * h - (rows - 1) * between;
        ports.slice(0, cols * rows).forEach((a, i) => { const x0 = left + i % cols * (cw + gap), y = top + Math.floor(i / cols) * (h + between);
          const g = p.x; p.bare(x0, y, cw, h, 6); p.box(now.mark, x0, y, cw, h, 6, 1);
          g.save(); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.textAlign = 'center'; g.font = `700 100px ${SANS}`; const size = Math.min(h * .78, (cw - 12) / g.measureText(a.code).width * 100, cw * .42); g.font = `700 ${size}px ${SANS}`;
          g.fillText(a.code, x0 + cw / 2, y + h / 2 + g.measureText('H').actualBoundingBoxAscent / 2); g.restore();
          for (const k of [x0, x0 + cw - 4]) p.bare(k, y + h / 2 - 1.25, 4, 2.5, 0); }); // the hinge
      });
      return [words, ports.length ? picture(ports.map(a => a.city).join(', ')) : null];
    },
    css: `.w-airports[data-size="2x1"] .figure{max-width:34%}`,
    cases: { most: { count: 40, airports: 24, since: `${now.config.firstYear}-02-12`, routes: 'AMS DXB BLR DEL BOM SFO JFK LAX NRT HND KIX LGW LCY EDI CPH LIS MEX CDG FRA SIN HKG SYD AKL'.split(' ').map(a => ({ from: a, fromCity: a, to: 'LHR', toCity: 'London', count: 1 })) }, least: { count: 1, airports: 2, routes: [{ from: 'LHR', fromCity: 'London', to: 'EDI', toCity: 'Edinburgh', count: 1 }] } },
  });
});
