/* Countries and cities. How to write a widget is at the top of travel.js

   COUNTRIES  One piece of glass, as wide as the grid, with a block for each country. Every block starts with room for the country's name, and then each day adds the same
              width. So more days is always wider, equal days are equal, and a day is worth the same in every country. That scale isn't strict proportion: with 292 days in one
              country and one in another, the small one would be a hairline.
              If the names don't fit side by side there are more rows. Then widths are in whole steps, so that every row is full and those rules still hold across all of them.
   COLOURS    The palette's own, by the order I first went to each country, over every year, so they never change. */
(window.NOW ||= []).push(now => {
  const { el, str, list, and, isDay, stat, n0 } = now, { min, max, floor, ceil, round, hypot, sqrt } = Math;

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
  const pale = c => { while (clear(c) < 6) c = mix(c, white, .06); return c; }, kept = new Map(), MOST = 18; // words have to read on every one of them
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
  /* What the words are set at in a block this tall */
  const scale = h => h > 230 ? { n: 72, name: 32, sub: 19, edge: 26 } : h > 185 ? { n: 52, name: 23, sub: 16, edge: 18 } : h > 145 ? { n: 38, name: 18.5, sub: 14, edge: 13 } : h > 108 ? { n: 33, name: 16.5, sub: 13, edge: 11 } : { n: 27, name: 15.5, sub: 13, edge: 10 };
  /* The same, a little smaller, for when that keeps them all in one row */
  const tighter = z => [z, { ...z, name: z.name * .89, edge: z.edge - 2 }, { ...z, name: max(14.5, z.name * .8), sub: max(12.5, z.sub * .92), edge: max(9, z.edge - 3) }];
  const least = (g, z) => ceil(max(long(n0(g.days), `500 ${z.n}px Sentient`) + 4 + long(g.days === 1 ? 'day' : 'days', `600 ${z.sub}px ${SANS}`), ...g.name.split(' ').map(w => long(w, `500 ${z.name}px Sentient`))) + 2 * z.edge + 2);
  const LOW = 76, seam = h => h > 108 ? 7 : 6; // the shortest a row can be, and the gap that a join crosses
  /* Room for each name, and never less than a country with fewer days has. G runs from the most days to the fewest */
  const floors = (G, z) => { const w = G.map(g => least(g, z)); for (let i = w.length - 2; i >= 0; i--) w[i] = max(w[i], w[i + 1]); G.forEach((g, i) => { if (i && G[i - 1].days === g.days) w[i] = w[i - 1]; }); return w; };
  function rowsOf(G, W, H) {
    for (let R = 1; R <= 12; R++) {
      const s = seam(H / R), h = (H - (R - 1) * s) / R; if (R > 1 && h < LOW) break; const z = scale(h), total = G.reduce((n, g) => n + g.days, 0);
      if (R === 1) { const all = tighter(z).map(z => { const F = floors(G, z); return { z, F, free: W - F.reduce((a, b) => a + b, 0) - (G.length - 1) * s }; }), q = all.find(q => q.free > W * .2) || (all[2].free > W * .06 && all[2]); if (q) return { h, s, z: q.z, rows: [G.map((g, i) => ({ g, w: q.F[i] + q.free * g.days / total }))] }; continue; }
      const rows = steps(G, floors(G, z), R, W, s); if (rows) return { h, s, z, rows };
    }
    return null;
  }
  /* Several rows: give each number of days a width in steps, never less for more days, so that the countries fill every row exactly. Of all the ways, the nearest to the one-row scale */
  function steps(G, F, R, W, s) {
    const total = G.reduce((n, g) => n + g.days, 0), free = R * W - F.reduce((a, b) => a + b, 0) - (G.length - R) * s; if (free < 0) return null;
    const kinds = [...new Set(G.map(g => g.days))].map(d => { const i = G.findIndex(g => g.days === d); return { d, n: G.filter(g => g.days === d).length, low: F[i], want: F[i] + free * d / total }; });
    for (const U of [12, 24]) {
      const one = (W + s) / U, all = [], at = kinds.map(k => ({ ...k, low: max(1, ceil((k.low + s) / one - .001)), want: min(U, (k.want + s) / one) })); let tries = 0;
      const after = at.map((_, i) => at.slice(i + 1).reduce((n, k) => n + k.n * k.low, 0));
      (function go(i, left, most, cost, got) { if (++tries > 6e4) return; if (i === at.length) { if (!left) all.push({ cost, got }); return; } const k = at[i]; for (let u = min(most, floor((left - after[i]) / k.n)); u >= k.low; u--) go(i + 1, left - u * k.n, u, cost + k.n * (u - k.want) ** 2 / k.want, [...got, u]); })(0, R * U, U, 0, []);
      for (const { got } of all.sort((a, b) => a.cost - b.cost).slice(0, 400)) { const items = G.map(g => ({ g, u: got[kinds.findIndex(k => k.d === g.days)] })), rows = fill(items, U); if (rows) return rows.map(r => r.map(({ g, u }) => ({ g, w: u * one - s }))); }
    }
    return null;
  }
  /* Put them in rows that each come to U. The widest left goes first */
  function fill(items, U) {
    let tries = 0; const go = left => { if (!left.length) return []; const [first, ...rest] = left; let out = null; (function pick(from, room, row) { if (out || ++tries > 4000) return; if (!room) { const more = go(rest.filter(q => !row.includes(q))); if (more) out = [row, ...more]; return; } for (let i = from; i < rest.length && !out; i++) if (rest[i].u <= room) pick(i + 1, room - rest[i].u, [...row, rest[i]]); })(0, U - first.u, [first]); return out; }; return go(items);
  }

  /* ---------- Countries ---------- */
  const css = `.tile.w-countries{padding:0;display:block}.w-countries li{position:absolute;white-space:nowrap;line-height:1.2}.w-countries .days{font:500 var(--n)/.9 var(--serif);font-variant-numeric:lining-nums}.w-countries .days span{font:600 var(--sub)/1 ${SANS}}.w-countries .name{font:500 var(--name)/1.06 var(--serif);white-space:normal;margin-top:.28em}.w-countries .at{font-size:var(--sub);white-space:normal;margin-top:.3em;text-wrap:balance}`;
  now.widgets(c => {
    if (!c.Y?.elapsed || !c.Y.countries.length) return []; const G = c.Y.countries.map(g => ({ ...g, all: cities(c.Y, g.code).map(q => q.c) }));
    /* With a few countries it's shorter than the grid, so that others fit beside it. With a lot, it's as many cells high as they need */
    const sizes = { any: ['fullx1'] }, edge = innerWidth < 620 ? 32 : innerWidth < 1080 ? 64 : 80; for (const n of [2, 4, 6, 8]) { const snug = innerWidth < 620 ? 10 : 12, W = document.documentElement.clientWidth - edge, cell = (W - (n - 1) * snug) / n, h = min(cell, n > 4 ? 159 : 999), wide = k => k * cell + (k - 1) * snug, fits = (k, t) => rowsOf(G, wide(k), t * h * .94 + (t - 1) * snug), out = []; const like = G.length < 2 ? 2 : G.length + 1; for (let k = like; k < n; k++) if (fits(k, 1)?.rows.length === 1) out.push(`${k}x1`); let t = 1; while (t < 6 && !fits(n, t)) t++; sizes[n] = [...out, `fullx${t}`]; }
    return [{
      id: 'countries', shows: 'countries', css, sizes, read: () => G,
      draw(G, c) {
        const nth = order(), ol = el('ul'), items = new Map(G.map(g => { const at = g.all.length ? el('p', 'at', and(g.all)) : null, e = el('li', '', el('p', 'days', n0(g.days), ' ', el('span', '', g.days === 1 ? 'day' : 'days')), el('p', 'name', g.name), at); ol.append(e); return [g, { e, at }]; }));
        c.glass(q => {
          const P = rowsOf(G, q.w, q.h) || { h: q.h, s: 6, z: scale(q.h), rows: [G.map(g => ({ g, w: (q.w - 6 * (G.length - 1)) / G.length }))] }, z = P.z, blocks = [], joins = [], rows = []; for (const [k, v] of Object.entries(z)) ol.style.setProperty('--' + k, v + 'px');
          P.rows.forEach((row, j) => { let x = 0; const y = j * (P.h + P.s), r = min(P.h * .17, 28), here = row.map(({ g, w }) => { const b = { x, y, w, h: P.h, r, tint: colour(nth.get(g.code)), g }; x += w + P.s; return b; }); rows.push(here); blocks.push(...here);
            here.slice(1).forEach((b, i) => { const a = here[i]; joins.push({ x: a.x + a.w - r, y: y + P.h * .2, w: P.s + 2 * r, h: P.h * .6, r: 1 }); }); });
          /* Rows are joined too, wherever a block has enough of another under it */
          rows.slice(1).forEach((low, j) => { for (const a of rows[j]) for (const b of low) { const l = max(a.x, b.x) + 24, w = min(a.x + a.w, b.x + b.w) - 24 - l; if (w > 40 && blocks.length + joins.length < 40) joins.push({ x: l + w * .15, y: a.y + a.h - 14, w: w * .7, h: P.s + 28, r: 1 }); } });
          for (const b of blocks) {
            const { e, at } = items.get(b.g), foot = b.h - z.edge * .8; Object.assign(e.style, { left: b.x + z.edge + 'px', top: b.y + z.edge + 'px', width: b.w - 2 * z.edge + 'px' }); if (!at) continue;
            const C = b.g.all, n = C.length, w = b.w - 2 * z.edge, fits = () => z.edge + e.offsetHeight <= foot && at.scrollWidth <= w + 1; at.hidden = false; for (const t of [and(C), n > 3 ? `${C[0]}, ${C[1]} and ${n - 2} more` : '', n > 2 ? `${C[0]} and ${n - 1} more` : '', n > 1 ? `${n} cities` : ''].filter(Boolean)) { at.textContent = t; if (fits()) break; at.textContent = ''; } at.hidden = !at.textContent;
          }
          return { blocks, joins, soft: 6 };
        });
        return ol;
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
        line.forEach((v, i) => { const h = H * (.3 + .68 * sqrt(v.n) / top) * (v.n === C[0].n ? 1 : .8 + .2 * (i * 7 % 5) / 4), y = q.y + q.h + 4 - h; p.box(now.mark, x, y, w, h + 8, w > 9 ? 2.5 : 1, 1); if (w > 9) { const s = max(2, min(w * .16, 7)), k = max(1, floor((w - s) / (s * 2.2))), pad = (w - k * s - (k - 1) * s * 1.2) / 2; for (let r = 0; y + pad + r * s * 2.4 + s < q.y + q.h; r++) for (let j = 0; j < k; j++) p.bare(x + pad + j * s * 2.2, y + pad + r * s * 2.4, s, s * 1.3, .5); } x += w + gap; });
      });
      return [stat('Cities', n0(C.length)), pic];
    },
    css: '.w-cities .art{flex:1;min-height:0}',
    cases: { one: [{ c: 'Kyoto', n: 1 }], most: Array.from({ length: 60 }, (_, i) => ({ c: 'City ' + i, n: 61 - i })) },
  });
});
