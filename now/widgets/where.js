/* Countries and cities. How to write a widget is at the top of travel.js

   COUNTRIES  The year as one long strip of glass, with a line drawn along it from the first stay to the last, so a country comes back every time I did. The line draws something
              from each place as it goes: they're in places.js. Coming back gets the country's next drawing, and a long stay has room for more than one.
              The more days the wider, so a longer stay is never narrower than a shorter one. It isn't strict proportion, or a day anywhere would be a hairline.
              If they don't fit side by side they carry on in another row, and there it only holds along each row. The line goes back round the outside to the start of the next
              one, and nothing else joins two rows, since only stays that followed each other may touch.
   COLOURS    The palette's own, by the order I first went to each country, over every year, so they never change. */
(window.NOW ||= []).push(now => {
  const { el, str, list, and, isDay, stat, n0, niceDay, many, the } = now, { min, max, floor, ceil, round, hypot, sqrt } = Math;

  /* ---------- Reading ---------- */
  const codeOK = c => /^[A-Z]{2}$/.test(c);
  const order = () => { const seen = new Map(); for (const Y of Object.values(now.years)) { for (const t of list(Y.timeline).filter(t => isDay(t.from)).sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : 0)) if (codeOK(t.countryCode) && !seen.has(t.countryCode)) seen.set(t.countryCode, seen.size); for (const c of Y.countries) if (!seen.has(c.code)) seen.set(c.code, seen.size); } return seen; };
  /* Every city by name, with its days, the most first */
  function cities(Y, code) {
    const m = new Map(), end = Y.days[Y.elapsed - 1]?.date; for (const t of list(Y.timeline)) { const c = str(t.city, 60); if (c && codeOK(t.countryCode) && (!code || t.countryCode === code) && isDay(t.from) && isDay(t.to) && t.from <= end) { const k = `${t.countryCode} ${c}`; m.set(k, { c, n: (m.get(k)?.n || 0) + (Date.parse(min2(t.to, end)) - Date.parse(t.from.slice(0, 10))) / 864e5 + 1 }); } }
    for (const q of Y.countries) if (!code || q.code === code) for (const c of q.cities) if (!m.has(`${q.code} ${c}`)) m.set(`${q.code} ${c}`, { c, n: 1 }); return [...m.values()].sort((a, b) => b.n - a.n);
  }
  const min2 = (a, b) => a.slice(0, 10) < b ? a.slice(0, 10) : b;

  /* ---------- Colours ---------- */
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), hex = c => '#' + c.map(v => round(max(0, min(1, v)) * 255).toString(16).padStart(2, '0')).join(''), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), white = [1, 1, 1];
  const lum = c => c.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0), clear = c => (lum(c) + .05) / (lum(rgb(now.inks.ink)) + .05);
  const pale = c => { while (clear(c) < 7.8) c = mix(c, white, .06); return c; }, kept = new Map(), MOST = 18; // words have to read on every one of them
  /* As far from each other as they'll go: the palette's own first, with "more" from config.json, then always the one least like those already in use. Worked out once. */
  function colours() {
    const K = now.inks, key = K.name || K.stains?.join() || ''; if (kept.has(key)) return kept.get(key); const P = rgb(K.paper), I = [K.sky, K.sun, K.land].map(rgb), out = []; let own = [], pool = [];
    own = [...new Set([...(K.stains || []), ...(K.more || [])])].map(rgb); if (!own.length) own = [mix(I[1], white, .3), mix(I[0], white, .5)]; const base = own.length > 2 ? own : I.slice(0, 2); own = own.map(c => ({ c: pale(c) }));
    base.forEach((a, i) => { for (const t of [.2, .4, .6, .75]) pool.push({ c: pale(mix(a, white, t)) }); for (const b of base.slice(0, i)) for (const t of [0, .35, .6]) pool.push({ c: pale(mix(mix(a, b, .5), white, t)) }); });
    const far = (a, b) => hypot(...a.map((v, i) => (v - b[i]) * [.8, 1, .6][i])), others = [P, rgb(plain())]; out.push(...own); pool = pool.filter(q => !own.includes(q));
    while (out.length < MOST && pool.length) { const least = q => min(...out.map(o => far(o.c, q.c)), ...others.map(o => far(o, q.c))), q = pool.reduce((a, b) => least(b) > least(a) ? b : a); pool.splice(pool.indexOf(q), 1); out.push(q); }
    kept.set(key, out); return out;
  }
  const plain = () => hex(mix(rgb(now.inks.paper), rgb(now.inks.ink), .1)), colour = n => { const c = colours(); return hex(c[n % c.length].c); };

  /* ---------- Sizing ---------- */
  const pen = document.createElement('canvas').getContext('2d'), long = (t, f) => { pen.font = f; return pen.measureText(t).width; }, SANS = '"Familjen Grotesk", system-ui, sans-serif', sum = a => a.reduce((x, y) => x + y, 0);
  /* n and sub are the sizes of the number and the name, pad is what's left above them, side what's clear either side, and apart the least there can be from one stay's words to the next's.
     A few stays have the same words as any other widget. A lot have smaller ones. draw() sets them, so there's one place to change them */
  const scale = (cols, many) => { const { type } = now.cellsOf(cols), z = many ? { roomy: { n: 46, sub: 18, pad: 22, side: 9 }, tight: { n: 28, sub: 13, pad: 14, side: 6 }, tiny: { n: 23, sub: 12, pad: 11, side: 5 } }[type] || { n: 34, sub: 15, pad: 17, side: 7 } : { roomy: { n: 72, sub: 19, pad: 26 }, tight: { n: 36, sub: 14, pad: 15 }, tiny: { n: 30, sub: 13, pad: 12 } }[type] || { n: 46, sub: 16, pad: 19 }; return { side: z.pad, apart: 14, ...z, tall: z.n + z.sub * 1.2 + 4 }; };
  const words = (g, z, most = 1e4) => ceil(max(long(n0(g.days), `500 ${z.n}px Sentient`) + long(g.days === 1 ? '\u00a0day' : '\u00a0days', `500 ${z.n / 2}px Sentient`) + 3, min(most, long(g.name, `600 ${z.sub}px ${SANS}`)))), least = (g, z, most) => words(g, z, most) + 2 * z.side;
  const NECK = 12, DIP = 6, LANE = 16, ROUND = 11; // how wide and deep the glass dips between two stays, the space between two rows, and what the line needs to get round the end of one
  const wideEnough = (G, z, most) => { const w = G.map(g => least(g, z, most)); return G.map(g => max(...G.map((o, i) => o.days <= g.days ? w[i] : 0))); }; // room for the words, and never less than a shorter stay has
  /* As few rows as will hold them, each { x, w, g } across W. small: rather than nothing, let the drawings be small */
  function rowsOf(G, W, H, z, small) {
    const D = G.map(g => sqrt(g.days));
    for (let R = 1; R <= 24; R++) {
      const h = (H - (R - 1) * LANE) / R; if (R > 1 && h < z.pad + z.tall + (small ? 40 : 82)) return null; let rows = null;
      if (R === 1) { const name = max(...G.map(g => long(g.name, `600 ${z.sub}px ${SANS}`))); let tight = null;
        /* One long name would make every longer stay as wide as itself. If that leaves nothing over it can have a little less than its due: the words beside it make room */
        for (const k of small ? [1, .97, .94, .91, .88, .84, .8] : [1, .97, .94]) { const F = wideEnough(G, z, name * k), free = W - sum(F); if (free < 0) continue; tight = F.map((f, i) => f + free * D[i] / sum(D)); if (free > W * .04) break; if (!small) tight = null; }
        if (tight) rows = [G.map((g, i) => ({ g, w: tight[i] }))]; }
      else rows = lines(G, R, W - 2 * ROUND, z);
      if (!rows) continue; const n = rows.length - 1;
      return { h, rows: rows.map((row, j) => { const from = n && j ? ROUND : 0, to = W - (n && j < n ? ROUND : 0), k = (to - from) / sum(row.map(b => b.w)); let x = from; return row.map(b => { const o = { ...b, x, w: b.w * k, y: j * (h + LANE), h }; x += o.w; return o; }); }) };
    }
    return null;
  }
  /* Broken like lines of text, as evenly as they go, and every row filled by itself */
  function lines(G, R, W, z) {
    const w = G.map(g => least(g, z)), n = G.length, memo = new Map(); const go = (i, r) => { if (i === n) return r === R ? { c: 0, b: [] } : null; if (r === R) return null; const k = i * 99 + r; if (memo.has(k)) return memo.get(k); let best = null, t = 0; for (let j = i; j < n; j++) { t += w[j]; if (t > W) break; const q = go(j + 1, r + 1); if (q) { const c = q.c + ((W - t) / W) ** 2 + .04 * (j - i + 1 - n / R) ** 2; if (!best || c < best.c) best = { c, b: [i, ...q.b] }; } } memo.set(k, best); return best; };
    const best = go(0, 0); if (!best) return null; return best.b.map((a, i) => { const row = G.slice(a, best.b[i + 1]), f = wideEnough(row, z), F = sum(f) <= W ? f : row.map(g => least(g, z)), left = W - sum(F), q = row.map(g => sqrt(g.days)); return row.map((g, j) => ({ g, w: F[j] + left * q[j] / sum(q) })); });
  }

  /* ---------- The line ---------- */
  function drawLine(p, q, P, z, nth) {
    const seen = new Map(), left = new Map(), spots = [], line = new Path2D(), shade = new Path2D(), solid = new Path2D(), way = new Path2D(), n = P.rows.length - 1, ground = y => q.y + y + P.h - max(13, P.h * .09), C = 8, L = q.x + 2.5, E = q.x + q.w - 2.5;
    for (const b of P.rows.flat()) left.set(b.g.code, (left.get(b.g.code) || 0) + 1);
    P.rows.forEach((row, j) => {
      const { y } = row[0], G = ground(y), tall = G - (q.y + y + z.pad + z.tall + 9), last = row.at(-1), end = q.x + last.x + last.w; if (!j) way.moveTo(q.x + 14, G);
      for (const b of row) {
        /* About the same size as each other whatever their shape. A longer stay has as many as there's room for, the one seen longest ago first, but leaves enough for the times still to come */
        const head = b === row[0] ? 13 : 7, room = b.w - head - (b === last ? 13 : 7), all = now.places(b.g.code, nth.get(b.g.code)), turn = seen.get(b.g.code) || [], picks = [], most = tall < 42 || b.g.days < 3 ? 1 : 5; seen.set(b.g.code, turn); left.set(b.g.code, left.get(b.g.code) - 1); let took = 0;
        for (const d of all.slice().sort((a, c) => turn.lastIndexOf(a) - turn.lastIndexOf(c))) { if (picks.length === most || (picks.length && all.length - new Set(turn).size <= left.get(b.g.code))) break; const s = min(tall / 104, room / d.w), w = d.w * s; if (picks.length && (took + w + 10 > room || turn.includes(d))) continue; picks.push({ d, s, w }); turn.push(d); took += w + (picks.length > 1 ? 10 : 0); }
        const air = min(26, (room - took) / picks.length); let x = q.x + b.x + head + (room - took - air * (picks.length - 1)) / 2;
        for (const { d, s, w } of picks) {
          const Y = G - 100 * s, M = new DOMMatrix([s, 0, 0, s, x, Y]), own = new Path2D(d.d); way.lineTo(x, G); line.addPath(own, M); shade.addPath(d.f ? new Path2D(d.f) : own, new DOMMatrix([s, 0, 0, s, x + 2, Y + 1.5])); if (d.b) solid.addPath(new Path2D(d.b), M);
          for (const [a, c, r, other] of d.s || []) spots.push([other ? now.SKY : now.SUN, x + a * s, Y + c * s, r * s]); way.moveTo(x + w, G); x += w + 10 + air;
        }
      }
      if (j === n) { way.lineTo(end - 14, G); return; }
      /* Out at the end of the row, back along the paper, and in at the start of the next */
      const mid = q.y + y + P.h + LANE / 2, low = ground(P.rows[j + 1][0].y), turn = (a, b, c, d) => way.quadraticCurveTo(a, b, c, d); way.lineTo(E - C, G); turn(E, G, E, G + C); way.lineTo(E, mid - C); turn(E, mid, E - C, mid); way.lineTo(L + C, mid); turn(L, mid, L, mid + C); way.lineTo(L, low - C); turn(L, low, L + C, low);
    });
    line.addPath(way); for (const s of spots) p.disc(...s, 1);
    p.ink(now.mark, .3).fill(shade, 'evenodd'); p.ink(now.mark, 1).fill(solid); const g = p.ink(now.mark, 1); g.lineWidth = P.h < 112 ? 2 : z.sub > 15 ? 3.2 : 2.6; g.lineCap = g.lineJoin = 'round'; g.stroke(line);
  }

  /* ---------- Countries ---------- */
  /* What people call them */
  const SHORT = { AE: 'UAE', GB: 'UK', US: 'US', BA: 'Bosnia', CD: 'DR Congo', DO: 'Dominican Rep.', PG: 'PNG', TT: 'Trinidad', VC: 'St Vincent' };
  /* Every stay in this year so far, in order. Going from city to city in one country is one stay, and so is a gap of a day or two that nothing's known about */
  function stays(Y) {
    const first = Y.days[0]?.date, end = Y.days[Y.elapsed - 1]?.date, known = new Set(Y.countries.map(c => c.code)), out = [], day = s => Date.parse(s) / 864e5;
    for (const t of list(Y.timeline).filter(t => isDay(t.from) && isDay(t.to) && known.has(t.countryCode)).sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : a.to < b.to ? -1 : 1)) {
      const a = t.from.slice(0, 10) < first ? first : t.from.slice(0, 10), b = min2(t.to, end); if (a > b) continue; const c = str(t.city, 60), was = out.at(-1);
      if (was?.code === t.countryCode && day(a) - day(was.to) <= 3) { if (c && !was.cities.includes(c)) was.cities.push(c); was.days += max(0, day(b) - max(day(a) - 1, day(was.to))); if (b > was.to) was.to = b; } else out.push({ code: t.countryCode, name: SHORT[t.countryCode] || Y.names.get(t.countryCode), from: a, to: b, days: day(b) - day(a) + 1, cities: c ? [c] : [] });
    }
    return out.length ? out : Y.countries.map(c => ({ code: c.code, name: SHORT[c.code] || c.name, days: c.days, cities: c.cities }));
  }
  const css = `.tile.w-countries{display:block;padding:0}.w-countries li{position:absolute;white-space:nowrap}.w-countries .label{font-size:var(--name)}.w-countries .value{font-size:var(--n);margin:4px 0 0}`;
  now.widgets(c => {
    if (!c.Y?.elapsed || !c.Y.countries.length) return []; const G = stays(c.Y), MOST = 12, sizeFor = cols => scale(cols, G.length > 3);
    /* With a few stays it's shorter than the grid, so that others fit beside it. With a lot, it's as many cells high as they need. On a phone there's no end to the page, so there it's taller before the drawings get small */
    const sizes = { any: ['fullx1'] }; for (const n of [2, 4, 6, 8]) { if (G.length < 2) { sizes[n] = ['1x1', '2x1']; continue; } const { cell, row, gap } = now.cellsOf(n), z = sizeFor(n), fits = (k, t) => rowsOf(G, k * cell + (k - 1) * gap, t * row + (t - 1) * gap, z, n > 2), out = []; for (let k = max(2, G.length); k < n; k++) if (fits(k, 1)?.rows.length === 1) out.push(`${k}x1`); let t = 1; while (t < MOST && !fits(n, t)) t++; sizes[n] = [...out, `fullx${t}`]; }
    return [{
      id: 'countries', shows: 'countries', css, sizes, read: () => G,
      draw(G, c) {
        const nth = order(), z = sizeFor(c.cols), box = el('div'), ol = el('ol'), items = new Map(G.map(g => { const e = el('li', '', stat(g.name, n0(g.days), null, g.days === 1 ? 'day' : 'days')); if (g.from) e.append(el('p', 'sr', `${g.from === g.to ? niceDay(g.from) : `${niceDay(g.from)} to ${niceDay(g.to)}`}${g.cities.length ? `: ${and(g.cities)}` : ''}`)); ol.append(e); return [g, e]; }));
        box.style.setProperty('--n', z.n + 'px'); box.style.setProperty('--name', z.sub + 'px'); box.append(ol, el('p', 'sr', `In all: ${and(c.Y.countries.map(q => `${many(q.days, 'day')} in ${the(q.name)}`))}`));
        const plan = q => rowsOf(G, q.w, q.h, z, c.cols > 2) || rowsOf(G, q.w, q.h, z, true) || { h: q.h, rows: [G.map((g, i) => ({ g, x: i * q.w / G.length, w: q.w / G.length, y: 0, h: q.h }))] };
        c.paint((p, q) => drawLine(p, q, plan(q), z, nth));
        c.glass(q => {
          const P = plan(q);
          for (const row of P.rows) {
            /* On the left of their stay, and moved along a little where two stays' words would come too close */
            const at = row.map(b => { const w = words(b.g, z); return { b, w, x: b.x + (b === row[0] ? z.pad : max(min(z.pad, (b.w - w) / 2), min(z.side + 1, (b.w - w) / 2))) }; }), from = at[0].x, end = row.at(-1).x + row.at(-1).w - min(z.pad, 13);
            for (let i = 0; i < 60; i++) { at.slice(1).forEach((s, j) => { const a = at[j], over = a.x + a.w + z.apart - s.x; if (over > 0) { a.x -= over / 2; s.x += over / 2; } }); at[0].x = max(at[0].x, from); at.at(-1).x = min(at.at(-1).x, end - at.at(-1).w); }
            for (const { b, x } of at) Object.assign(items.get(b.g).style, { left: x + 'px', top: b.y + z.pad + 'px' });
          }
          /* One strip for each row, a little lower than its stays, so the edge dips where one gives way to the next and the two colours run together there */
          return { soft: 14, pieces: P.rows.map(row => { const [a] = row, e = row.at(-1), one = row.length < 2, r = min(q.r, P.h / 2); return { blocks: row.map(b => { const l = b === a ? 0 : NECK / 2, w = b.w - l - (b === e ? 0 : NECK / 2); return { x: b.x + l, y: b.y, w, h: b.h, r, tint: colour(nth.get(b.g.code)) }; }), joins: one ? [] : [{ x: a.x + DIP, y: a.y + DIP, w: e.x + e.w - a.x - 2 * DIP, h: P.h - 2 * DIP, r: r - 4 }] }; }) };
        });
        return box;
      },
    }];
  });

  /* ---------- Cities: a skyline, with a building for each. More days there, more floors ---------- */
  now.widget({
    id: 'cities', shows: 'cities', sizes: ['1x1', '2x1'], stain: 4,
    read: c => { const v = c.Y?.elapsed ? cities(c.Y) : []; return v.length ? v : null; },
    draw(C, c) {
      const pic = el('div', 'art'); pic.setAttribute('role', 'img'); pic.setAttribute('aria-label', and(C.map(q => q.c)));
      c.paint((p, q) => {
        const b = now.boxOf(pic), n = min(C.length, floor(b.w / 5)), gap = n > 14 ? 2.2 : 3, w = min((b.w - (n - 1) * gap) / n, b.h * .55), H = q.y + q.h - b.y + 4, top = sqrt(C[0].n); let x = b.x + (b.w - n * w - (n - 1) * gap) / 2;
        /* The tallest stands in the middle and the rest fall away to each side */
        const line = []; C.slice(0, n).forEach((v, i) => i % 2 ? line.unshift(v) : line.push(v));
        line.forEach((v, i) => { const h = H * (.34 + .64 * sqrt(v.n) / top) * (v.n === C[0].n ? 1 : .7 + .3 * (i * 7 % 5) / 4), y = q.y + q.h + 4 - h; p.box(now.mark, x, y, w, h + 8, w > 9 ? 2.5 : 1, 1); if (w > 9) { const s = max(2, min(w * .16, 7)), k = max(1, floor((w - s) / (s * 2.2))), pad = (w - k * s - (k - 1) * s * 1.2) / 2; for (let r = 0; y + pad + r * s * 2.4 + s < q.y + q.h; r++) for (let j = 0; j < k; j++) p.bare(x + pad + j * s * 2.2, y + pad + r * s * 2.4, s, s * 1.3, .5); } x += w + gap; });
      });
      return [stat('Cities', n0(C.length)), pic];
    },
    css: '.w-cities .art{flex:1;min-height:0}',
    cases: { one: [{ c: 'Kyoto', n: 1 }], most: Array.from({ length: 60 }, (_, i) => ({ c: 'City ' + i, n: 61 - i })) },
  });
});
