/* Countries and cities. How to write a widget is at the top of travel.js

   COUNTRIES  One piece of glass, as wide as the grid, with a block for each stay in the order they happened, so a country comes back every time I did. Every block starts with
              room for its words, and the more days the wider, so a longer stay is always wider and equal ones are equal. It isn't strict proportion, or a day anywhere would be
              a hairline. If they don't fit side by side they carry on in a second row, and so on, and every row is full.
              On a phone, where a row only has two or three, that only holds along each row.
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
  const pen = document.createElement('canvas').getContext('2d'), long = (t, f) => { pen.font = f; return pen.measureText(t).width; }, SANS = '"Familjen Grotesk", system-ui, sans-serif';
  /* The words are the same size as in any other widget. tall is how high the name and number stand, and need is the shortest a block can be */
  const scale = n => { const { type } = now.cellsOf(n), z = type === 'roomy' ? { n: 72, sub: 19, pad: 26 } : type === 'tiny' ? { n: 30, sub: 13, pad: 12 } : type === 'tight' ? { n: 36, sub: 14, pad: 15 } : { n: 46, sub: 16, pad: 19 }, tall = z.n + z.sub * 1.2 + (type === 'tiny' ? 3 : 5); return { ...z, tall, need: tall + min(z.pad, 13) * 1.55 }; };
  const least = (g, z) => ceil(max(long(n0(g.days), `500 ${z.n}px Sentient`) + long(g.days === 1 ? '\u00a0day' : '\u00a0days', `500 ${z.n / 2}px Sentient`) + 4, long(g.name, `600 ${z.sub}px ${SANS}`)) + 2 * z.pad + 1);
  const seam = h => h > 108 ? 7 : 6; // the gap that a join crosses
  /* Room for the words, and never less than a shorter stay has */
  const floors = (G, z) => { const w = G.map(g => least(g, z)); return G.map(g => max(...G.map((o, i) => o.days <= g.days ? w[i] : 0))); };
  const sum = a => a.reduce((x, y) => x + y, 0);
  function rowsOf(G, W, H, n) {
    const z = scale(n), F = floors(G, z), D = G.map(g => g.days), cut = (w, breaks) => { const rows = []; [0, ...breaks].forEach((a, i, b) => rows.push(G.slice(a, b[i + 1]).map((g, j) => ({ g, w: w[a + j] })))); return rows; };
    for (let R = 1; R <= 14; R++) {
      const s = seam(H / R), h = (H - (R - 1) * s) / R; if (h < z.need && R > 1) break; const wide = n => W - (n - 1) * s; let rows = null;
      if (R === 1) { const free = wide(G.length) - sum(F); if (free >= 0) rows = cut(F.map((f, i) => f + free * D[i] / sum(D)), []); }
      /* Two rows: a width is its room and then k times days to the power of p. For each place to break the line there's one k and p that fill both rows, and the best is the nearest to a plain half */
      else if (R === 2) { let best = null; for (let b = 1; b < G.length; b++) { const A = wide(b) - sum(F.slice(0, b)), B = wide(G.length - b) - sum(F.slice(b)); if (A < 0 || B < 0) continue; const off = p => { const q = D.map(d => d ** p), a = sum(q.slice(0, b)), t = sum(q); return a / t - A / (A + B); }; let lo = .1, hi = 1.3; if (off(lo) * off(hi) > 0) continue; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (off(lo) * off(m) <= 0) hi = m; else lo = m; } if (!best || Math.abs(lo - .5) < Math.abs(best.p - .5)) best = { b, p: lo, k: (A + B) / sum(D.map(d => d ** lo)) }; } if (best) rows = cut(F.map((f, i) => f + best.k * D[i] ** best.p), [best.b]); }
      if (!rows && R > 1) rows = each(G, R, W, s, z); if (rows) return { h, s, z, rows };
    }
    return null;
  }
  /* More rows than that: broken like lines of text, as evenly as they go, and every row filled by itself */
  function each(G, R, W, s, z) {
    const w = G.map(g => least(g, z)), n = G.length, memo = new Map(); const go = (i, r) => { if (i === n) return r === R ? { c: 0, b: [] } : null; if (r === R) return null; const k = i * 99 + r; if (memo.has(k)) return memo.get(k); let best = null, t = -s; for (let j = i; j < n; j++) { t += w[j] + s; if (t > W) break; const q = go(j + 1, r + 1); if (q) { const c = q.c + (j - i + 1 - n / R) ** 2 + ((W - t) / W) ** 2; if (!best || c < best.c) best = { c, b: [i, ...q.b] }; } } memo.set(k, best); return best; };
    const best = go(0, 0); if (!best) return null; return best.b.map((a, i) => { const row = G.slice(a, best.b[i + 1]), f = row.map(g => max(...row.map(o => o.days <= g.days ? least(o, z) : 0))), free = W - (row.length - 1) * s - sum(f), F = free >= 0 ? f : row.map(g => least(g, z)), left = W - (row.length - 1) * s - sum(F), q = row.map(g => sqrt(g.days)); return row.map((g, j) => ({ g, w: F[j] + left * q[j] / sum(q) })); });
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
  const css = `.tile.w-countries{display:block;padding:0}.w-countries li{position:absolute;white-space:nowrap}`;
  now.widgets(c => {
    if (!c.Y?.elapsed || !c.Y.countries.length) return []; const G = stays(c.Y);
    /* With a few stays it's shorter than the grid, so that others fit beside it. With a lot, it's as many cells high as they need */
    const sizes = { any: ['fullx1'] }; for (const n of [2, 4, 6, 8]) { if (G.length < 2) { sizes[n] = ['1x1', '2x1']; continue; } const { cell, row, gap } = now.cellsOf(n), fits = (k, t) => rowsOf(G, k * cell + (k - 1) * gap, t * row + (t - 1) * gap, n), out = []; for (let k = max(2, G.length); k < n; k++) if (fits(k, 1)?.rows.length === 1) out.push(`${k}x1`); let t = 1; while (t < 6 && !fits(n, t)) t++; sizes[n] = [...out, `fullx${t}`]; }
    return [{
      id: 'countries', shows: 'countries', css, sizes, read: () => G,
      draw(G, c) {
        const nth = order(), box = el('div'), ol = el('ol'), items = new Map(G.map(g => { const e = el('li', '', stat(g.name, n0(g.days), and(g.cities) || ' ', g.days === 1 ? 'day' : 'days')); if (g.from) e.append(el('p', 'sr', g.from === g.to ? niceDay(g.from) : `${niceDay(g.from)} to ${niceDay(g.to)}`)); ol.append(e); return [g, { e, at: e.querySelector('.line') }]; }));
        box.append(ol, el('p', 'sr', `In all: ${and(c.Y.countries.map(q => `${many(q.days, 'day')} in ${the(q.name)}`))}`));
        c.glass(q => {
          const P = rowsOf(G, q.w, q.h, c.cols) || { h: q.h, s: 6, z: scale(c.cols), rows: [G.map(g => ({ g, w: (q.w - 6 * (G.length - 1)) / G.length }))] }, z = P.z, blocks = [], joins = [], rows = [], r = G.length > 1 ? min(P.h * .27, 44) : q.r;
          P.rows.forEach((row, j) => { let x = 0; const y = j * (P.h + P.s), here = row.map(({ g, w }) => { const b = { x, y, w, h: P.h, r: min(r, w * .42), tint: colour(nth.get(g.code)), g }; x += w + P.s; return b; }); rows.push(here); blocks.push(...here);
            here.slice(1).forEach((b, i) => { const a = here[i]; joins.push({ x: a.x + a.w - r, y: y + P.h * .2, w: P.s + 2 * r, h: P.h * .64, r: 1 }); }); });
          /* Rows are joined once each, always at the same place */
          rows.slice(1).forEach((low, j) => { const a = rows[j][0], w = min(a.w, low[0].w) * .4; joins.push({ x: r, y: a.y + a.h - r, w, h: P.s + 2 * r, r: 1 }); });
          /* The words sit in the middle of a low block, and where they do in any other widget in a tall one. Cities are only there if a whole row of them has room to spare */
          for (const row of rows) {
            const own = row.map(b => ({ b, ...items.get(b.g) })), line = z.sub * 1.2 + 4, roomFor = P.h - z.tall - line >= 2 * z.pad; for (const { b, e, at } of own) { at.hidden = false; const p = blocks.length < 2 ? z.pad : Math.min(max(z.pad, (P.h - z.tall) / 2), z.pad * 1.35); Object.assign(e.style, { left: b.x + min(p, max(z.pad, (b.w - least(b.g, z)) / 2 + z.pad)) + 'px', top: b.y + (P.h - z.tall < 3.2 * z.pad ? (P.h - z.tall) / 2 : p) + 'px' }); }
            const all = roomFor && own.every(({ b, at }) => b.g.cities.length && at.scrollWidth <= b.w - 2 * z.pad); for (const { at } of own) at.hidden = !all;
          }
          return { blocks, joins, soft: 12 };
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
