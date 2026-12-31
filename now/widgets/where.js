/* Where I've been: one joined-up strip on the grid with a block for every stay, and a small box for each country. The contract is at the top of travel.js.
   ORDER      Every stay gets a block, by the date it began, however short. Stays can share a date, as a day of travelling counts for each place, so nothing is shown as a share of the year.
   WIDTHS     Every block starts at the same width, BASE of a cell, and each day adds the same amount. So a day is still a block, equal stays are equal, and longer is always wider.
              The marks inside are one for each day. If the starting widths would take over half the strip, it wraps into more rows by date, and a long stay may carry on in the next.
   WORDS      A block has its dates if they fit, and on each country's longest stay the name too. Every country is named in its own box, unless one stay is the whole year so far: then the strip says it all.
   COLOURS    The palette's own, by the order I first went to each country, over every year, so they never change.
   SETTING    "where" in config.json is "glass" or "print": the same shapes as a piece of glass, or as flat ink on paper. ?where=print tries it. */
(window.NOW ||= []).push(now => {
  const { el, str, list, many, and, isDay, inUTC, config } = now, BASE = .17, GAP = .032, SEA = 'sea', DAY = 864e5, { min, max, floor, ceil, round, log, hypot } = Math;
  const printed = () => (new URLSearchParams(location.search).get('where') || config.where) === 'print', small = () => innerWidth < 620;
  const at = s => Date.parse(s.slice(0, 10) + 'T00:00:00Z'), day = t => new Date(t).toISOString().slice(0, 10);

  /* ---------- Reading ---------- */
  /* Days at sea have a place and no country code. Two in the same country that touch or share a date are one stay, unless there's somewhere else in between: a day trip out and back makes two */
  function stays(Y) {
    if (!Y?.elapsed) return []; const first = at(Y.days[0].date), last = at(Y.days[Y.elapsed - 1].date), out = [];
    const all = list(Y.timeline).filter(t => isDay(t.from) && isDay(t.to)).map(t => ({ code: /^[A-Z]{2}$/.test(t.countryCode) ? t.countryCode : !t.countryCode && str(t.city, 60) ? SEA : null, city: t.countryCode ? str(t.city, 60) : '', a: max(first, at(t.from)), z: min(last, at(t.to)) })).filter(t => t.code && t.z >= t.a).sort((p, q) => p.a - q.a || p.z - q.z);
    for (const t of all) { const i = out.findLastIndex(s => s.code === t.code), l = out[i], n = (t.z - t.a) / DAY + 1, one = l && t.a <= l.z + DAY && out.slice(i + 1).every(s => s.z < l.z); if (one) l.z = max(l.z, t.z); else out.push(t); const s = one ? l : t; s.n = (s.z - s.a) / DAY + 1; (s.cities ||= new Map()).set(t.city, (s.cities.get(t.city) || 0) + n); }
    return out;
  }
  const order = () => { const seen = new Map(), add = c => { if (c !== SEA && !seen.has(c)) seen.set(c, seen.size); }; for (const Y of Object.values(now.years)) { stays(Y).forEach(s => add(s.code)); Y.countries.forEach(c => add(c.code)); } return seen; };
  function read(Y) {
    const S = stays(Y); if (!Y?.elapsed || !(S.length || Y.countries.length)) return null; const nth = order(), G = Y.countries.map(c => ({ code: c.code, name: c.name, days: c.days, nth: nth.get(c.code) }));
    for (const code of new Set(S.map(s => s.code).filter(c => !G.some(g => g.code === c)))) { const on = new Set(); for (const s of S) if (s.code === code) for (let t = s.a; t <= s.z; t += DAY) on.add(t); G.push({ code, name: code === SEA ? 'At sea' : code, days: on.size, nth: code === SEA ? -1 : nth.get(code) }); }
    for (const g of G) { const m = new Map(); for (const s of S) if (s.code === g.code) for (const [c, n] of s.cities) if (c) m.set(c, (m.get(c) || 0) + n); g.cities = [...m].sort((a, b) => b[1] - a[1]).map(q => q[0]); }
    for (const s of S) s.g = G.find(g => g.code === s.code); return { stays: S, places: G, alone: S.length === 1 && G.length === 1 };
  }
  const named = (t, m = 'short') => inUTC(day(t), { day: 'numeric', month: m }), when = (a, n, m) => { const z = a + (n - 1) * DAY; return n < 2 ? named(a, m) : `${day(a).slice(0, 7) === day(z).slice(0, 7) ? +day(a).slice(8) : named(a, m)} to ${named(z, m)}`; };

  /* ---------- Colours ---------- */
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), hex = c => '#' + c.map(v => round(max(0, min(1, v)) * 255).toString(16).padStart(2, '0')).join(''), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), white = [1, 1, 1];
  const lum = c => c.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0), clear = c => (lum(c) + .05) / (lum(rgb(now.inks.ink)) + .05);
  const pale = c => { while (clear(c) < 6) c = mix(c, white, .06); return c; }, kept = new Map(), MOST = 18; // words have to read on every one of them
  /* As far from each other as they'll go: the palette's own first, with "more" from config.json, then always the one least like those already in use. Worked out once.
     In print, two inks only go over each other if words would still read on them, unless there are too few inks to manage without */
  function colours() {
    const K = now.inks, key = K.name + printed(); if (kept.has(key)) return kept.get(key); const P = rgb(K.paper), I = [K.sky, K.sun, K.land].map(rgb), out = []; let own = [], pool = [];
    if (printed()) {
      const T = [0, .2, .42, .7, 1], used = q => q.ink.filter(Boolean).length, laid = ink => ({ ink, c: ink.reduce((c, t, i) => c.map((v, j) => v * (1 - t + t * I[i][j] / P[j])), P) }), pure = q => used(q) === 1 && q.ink.includes(1) ? q.ink.indexOf(1) : 9;
      for (const a of T) for (const b of T) for (const c of K.land === K.sky ? [0] : T) pool.push(laid([a, b, c])); pool = pool.filter(q => used(q) && used(q) < 3 && clear(q.c) >= 5.5);
      const clean = pool.filter(q => used(q) < 2 || clear(laid(q.ink.map(t => t ? 1 : 0)).c) >= 4.5); if (clean.length >= MOST) pool = clean; own = [...pool].sort((a, b) => pure(a) - pure(b)).slice(0, 1);
    } else {
      own = [...new Set([...(K.stains || []), ...(K.more || [])])].map(rgb); if (!own.length) own = [mix(I[1], white, .3), mix(I[0], white, .5)]; const base = own.length > 2 ? own : I.slice(0, 2); own = own.map(c => ({ c: pale(c) }));
      base.forEach((a, i) => { for (const t of [.2, .4, .6, .75]) pool.push({ c: pale(mix(a, white, t)) }); for (const b of base.slice(0, i)) for (const t of [0, .35, .6]) pool.push({ c: pale(mix(mix(a, b, .5), white, t)) }); });
    }
    const far = (a, b) => hypot(...a.map((v, i) => (v - b[i]) * [.8, 1, .6][i])), others = [P, rgb(plain())]; out.push(...own); pool = pool.filter(q => !own.includes(q));
    while (out.length < MOST && pool.length) { const least = q => min(...out.map(o => far(o.c, q.c)), ...others.map(o => far(o, q.c))), q = pool.reduce((a, b) => least(b) > least(a) ? b : a); pool.splice(pool.indexOf(q), 1); out.push(q); }
    kept.set(key, out); return out;
  }
  const plain = () => hex(mix(rgb(now.inks.paper), rgb(now.inks.ink), .1)), nthOf = n => { const c = colours(); return c[n % c.length]; }, colour = g => g.nth < 0 ? plain() : hex(nthOf(g.nth).c); // days at sea have no colour

  /* ---------- The strip ---------- */
  /* How many rows it needs on a grid this many cells wide */
  const rowsFor = (S, cols) => min(6, max(1, ceil(S.length * (BASE + GAP) / (.5 * (cols + (cols - 1) * .065)))));
  /* Cut into rows of one length. Where to cut is chosen so that a day is as near as possible the same width in every row */
  function wrap(S, R, w, cell, snug) {
    const gap = cell * GAP, turn = gap * 2, base = min(cell * BASE, .7 * R * w / S.length - gap), N = S.reduce((n, s) => n + s.n, 0), of = [], first = []; S.forEach((s, i) => { for (let j = 0; j < s.n; j++) { of.push(i); first.push(j); } }); R = min(R, N);
    const room = (r, a, b) => { const n = of[b - 1] - of[a] + 1; return (w - (r ? turn : 0) - (r < R - 1 ? turn : 0) - n * base - (n - 1) * gap) / (b - a); }, K = (w * R - 2 * turn * (R - 1) - S.length * base - (S.length - R) * gap) / N;
    const cut = b => b === N || !first[b] ? 0 : min(first[b], S[of[b]].n - first[b]) < 7 ? Infinity : .003; let best = new Map([[0, { cost: 0, at: [0] }]]);
    for (let r = 0; r < R; r++) { const next = new Map(), end = r === R - 1; for (const [a, q] of best) for (let b = end ? N : a + 1; b <= (end ? N : N - 1); b++) { const k = room(r, a, b), c = k > 0 ? q.cost + log(k / K) ** 2 + cut(b) : Infinity; if (c < (next.get(b)?.cost ?? Infinity)) next.set(b, { cost: c, at: [...q.at, b] }); } best = next; }
    const cuts = best.get(N)?.at; if (!cuts) return R > 1 ? wrap(S, R - 1, w, cell, snug) : [];
    return Array.from({ length: R }, (_, r) => {
      const a = cuts[r], b = cuts[r + 1], k = room(r, a, b), y = r * (cell + snug), blocks = []; let x = r ? turn : 0;
      for (let i = a; i < b;) { const s = S[of[i]], n = min(b - i, s.n - first[i]), wd = base + n * k; blocks.push({ s, g: s.g, a: s.a + first[i] * DAY, n, x, y, w: wd, h: cell, r: min(cell * .235, wd / 2), tint: colour(s.g) }); x += wd + gap; i += n; }
      /* The join runs out to the edge where the strip carries on in another row */
      const l = r ? 0 : blocks[0].x + blocks[0].w / 2, z = r < R - 1 ? w : blocks.at(-1).x + blocks.at(-1).w / 2; return { blocks, joins: blocks.length > 1 || R > 1 ? [{ x: l, y: y + cell * .18, w: z - l, h: cell * .64, r: 1 }] : [] };
    });
  }
  const pen = document.createElement('canvas').getContext('2d'), long = (t, f) => { pen.font = f; return pen.measureText(t).width; };
  /* A line whole, or cut in two at the best place, or nothing if neither fits */
  const setIn = (t, f, w) => { const q = t.split(' '), all = [[t]]; for (let i = 1; i < q.length; i++) all.push([q.slice(0, i).join(' '), q.slice(i).join(' ')]); const wide = L => max(...L.map(l => long(l, f))); return all.filter(L => wide(L) <= w - 1).sort((a, b) => a.length - b.length || wide(a) - wide(b))[0]; };
  const days = g => el('p', 'days', el('span', 'n', now.n0(g.days)), ' ', el('span', 'u', g.days === 1 ? 'day' : 'days'));
  function write(box, rows, alone, cell, snug) {
    box.textContent = ''; const all = rows.flatMap(r => r.blocks), top = new Map(), size = small() ? 14 : 15, sans = `600 ${size}px "Familjen Grotesk"`, serif = s => `500 ${s}px Sentient`; for (const b of all) if (b.n > (top.get(b.g)?.n || 0)) top.set(b.g, b);
    for (const b of all) {
      const edge = b.edge = b.r - (b.r - 8) * .72, w = b.w - 2 * edge, wide = alone ? min(w * .42, cell * 1.4) : w, d = setIn(when(b.a, b.n), sans, wide); b.foot = b.r > 32 ? 8 : 11; b.top = 11; b.words = 0;
      let s = alone ? min(30, cell * .15) : small() ? 18 : 22, m = top.get(b.g) === b && setIn(b.g.name, serif(s), wide); while (alone && !m && s > 12) m = setIn(b.g.name, serif(--s), wide); if (!d && !m) continue; b.top = 0;
      const t = el('div', 'in'); t.style.cssText = `left:${b.x + edge}px;top:${b.y + edge}px;font-size:${size}px`;
      if (alone) { const n = days(b.g); n.style.setProperty('--n', cell * (small() ? .32 : .4) + 'px'); n.style.marginBottom = '8px'; t.append(n); }
      if (m) { const q = el('b', '', ...m.map(l => el('span', '', l))); q.style.fontSize = s + 'px'; t.append(q); b.top += m.length * s * 1.1 + 3; }
      if (alone && b.g.cities.length && long(b.g.cities.join(', '), sans) < wide) t.append(el('span', '', and(b.g.cities)));
      if (d) { t.append(...d.map(l => el('span', '', l))); b.top += d.length * size * 1.25; } b.top += 10; box.append(t); if (alone) b.words = max(t.offsetWidth + 18, small() ? 0 : cell + snug - edge);
    }
    /* One mark for each day, the same size in every block, as large as the tightest one allows */
    let p = cell * .55; const fits = () => all.every(b => { const w = b.w - 2 * b.edge - b.words, h = cell - 2 * b.edge - (alone ? 0 : b.top + b.foot); b.cols = floor((w + p * .3) / p); b.down = floor((h + p * .3) / p); return b.cols * b.down >= b.n; }); while (p > 3 && !fits()) p -= .25;
    for (const b of all) {
      /* A long stay's are a little larger, and spaced to reach the far side */
      const w = b.w - 2 * b.edge - b.words, h = cell - 2 * b.edge - (alone ? 0 : b.top + b.foot); let q = p; while (!alone && q < p * 1.3 && floor((w + (q + .25) * .3) / (q + .25)) * floor((h + (q + .25) * .3) / (q + .25)) >= b.n) q += .25;
      if (b.n > 9) { b.cols = floor((w + q * .3) / q); b.down = floor((h + q * .3) / q); } else q = p; b.p = q; if (alone) while (b.down > 1 && ceil(b.n / (b.down - 1)) <= b.cols) b.down--;
      const n = ceil(b.n / b.down); b.across = !alone && n > 2 ? max(q, min(q * 1.5, (w - q * .68) / (n - 1))) : q;
    }
  }
  const mark = (p, x, y, q) => p.box(now.mark, x, y, q, q, q * .3, 1);
  function paint(p, o, rows, alone) {
    for (const r of rows) r.blocks.forEach((b, i) => {
      if (printed()) { const l = r.blocks[i - 1], n = r.blocks[i + 1], j = r.joins[0]; (b.g.nth < 0 ? [[now.mark, .14]] : nthOf(b.g.nth).ink.map((t, k) => [k, t])).forEach(([k, t]) => { if (!t) return; const x = p.ink(k, t); x.beginPath(); x.roundRect(o.x + b.x, o.y + b.y, b.w, b.h, b.r); if (j) { const f = l ? (l.x + l.w + b.x) / 2 : min(j.x, b.x + b.w / 2), z = n ? (b.x + b.w + n.x) / 2 : max(j.x + j.w, b.x + b.w / 2); x.rect(o.x + f, o.y + j.y, z - f, j.h); } x.fill(); }); }
      const s = b.p, q = s * .68, wide = (ceil(b.n / b.down) - 1) * b.across + q, tall = min(b.n, b.down) * s - s * .32, X = o.x + b.x + (alone ? b.edge + b.words : b.w - 2 * b.edge < s * 2 ? (b.w - wide) / 2 : b.edge), Y = o.y + b.y + (alone ? (b.h - tall) / 2 : b.h - b.edge - b.foot - tall);
      for (let d = 0; d < b.n; d++) mark(p, X + floor(d / b.down) * b.across, Y + (d % b.down) * s, q);
    });
  }
  const css = `.w-where .in{position:absolute;white-space:nowrap;line-height:1.25}.w-where .in b{display:block;font:500 22px/1.1 var(--serif);margin-bottom:3px}.w-where .in b span,.w-where .in>span{display:block}
.days{display:flex;align-items:baseline;gap:6px;white-space:nowrap;line-height:1}.days .n{font:500 var(--n,56px)/.86 var(--serif);font-variant-numeric:lining-nums}.days .u{font-size:17px}
.tile.land{display:grid;grid-template:auto auto minmax(0,1fr)/minmax(0,1fr);gap:0}.land h3{font-size:var(--name,22px);line-height:1.08;margin-top:7px;text-wrap:balance}.land .at{margin-top:4px;text-wrap:balance}.land .mini{align-self:end;height:var(--mini,34px)}
.tile.land[data-size="2x1"]{grid-template:auto minmax(0,1fr)/minmax(0,1fr) minmax(0,1fr);column-gap:24px}.land[data-size="2x1"]>div:not(.mini){align-self:end}.land[data-size="2x1"] .mini{grid-area:1/2/3/3;height:auto;align-self:stretch}`;

  now.widgets(c => {
    const v = read(c.Y); if (!v) return []; const few = v.alone ? 0 : v.places.length, full = cols => [`fullx${rowsFor(v.stays, cols)}`];
    /* With only one or two countries the strip is shorter, so that their boxes finish its row and nothing is left over for below the map */
    const six = few === 1 ? ['4x1', ...full(6)] : few === 2 ? [`4x${min(2, rowsFor(v.stays, 4))}`, ...full(6)] : full(6), four = few === 1 ? ['2x1', ...full(4)] : full(4);
    return [{
      id: 'where', shows: 'countries', heading: "Where I've been", css, sizes: { 6: six, 4: four, 2: full(2) }, read: () => v.stays.length ? v : null,
      draw(v, c) {
        const box = el('div'); box.setAttribute('aria-hidden', 'true'); let rows = [];
        c.glass(q => { const snug = parseFloat(getComputedStyle(box.closest('.grid')).rowGap) || 0, cell = (q.h - (c.h - 1) * snug) / c.h; rows = wrap(v.stays, c.h, q.w, cell, snug); write(box, rows, v.alone, cell, snug); return printed() ? { blocks: [] } : { pieces: rows, soft: 4 }; });
        c.paint((p, q) => paint(p, q, rows, v.alone)); return [el('ol', 'sr', ...v.stays.map(s => el('li', '', `${s.g.name}, ${many(s.n, 'day')}, ${when(s.a, s.n, 'long')}`))), box];
      },
    }, ...(v.alone ? [] : v.places.map(g => country(g, v.stays)))];
  });

  /* A country: its days, its name, its towns if they fit, and the whole strip in small with its own blocks inked in */
  function country(g, S) {
    return { id: `country-${g.code}`, shows: 'days', class: 'land', sizes: ['1x1', '2x1'], read: () => g,
      draw(_, c) {
        const two = c.w > 1, line = days(g), at = g.cities.length ? el('p', 'at') : null, words = el('div', '', el('h3', '', g.name), at), mini = el('div', 'mini'); mini.setAttribute('aria-hidden', 'true');
        c.glass(q => ({ blocks: [{ ...q, tint: colour(g) }] })); // the same colour as its blocks, whatever's next to it
        c.paint((p, o) => {
          fit(o.h); const b = now.boxOf(mini), gap = max(1, b.w * .006), base = max(2, min(b.w * .025, b.w * .4 / S.length)), k = max(0, (b.w - S.length * base - (S.length - 1) * gap) / S.reduce((n, s) => n + s.n, 0)); let x = b.x;
          S.forEach((s, i) => { const w = base + s.n * k; if (i) p.box(now.mark, x - gap, b.y + b.h * .2, gap, b.h * .6, 0, .26); p.box(now.mark, x, b.y, w, b.h, min(w / 2, b.h * .25), s.code === g.code ? 1 : .26); x += w + gap; });
        });
        /* Set as large as the cell allows, and if the towns don't fit it says fewer of them */
        function fit(cell) {
          const set = (k, v) => line.parentElement.style.setProperty(k, v + 'px'), big = cell * (two ? .4 : small() ? .29 : .32), tall = two ? [.3, .22] : [.22, .16, .115]; set('--n', big); set('--name', two ? min(27, cell * .13) : max(17, min(24, cell * .102))); for (let n = big; line.scrollWidth > line.clientWidth && n > 20; n -= 2) set('--n', n);
          const C = g.cities, n = C.length, free = () => (two ? words.getBoundingClientRect().top - line.getBoundingClientRect().bottom : mini.getBoundingClientRect().top - words.getBoundingClientRect().bottom) >= 6 && words.scrollWidth <= words.clientWidth + 1, tries = () => tall.some(k => { set('--mini', cell * k); return free(); });
          if (at) { at.hidden = false; for (const t of [and(C), n > 2 ? `${C[0]} and ${n - 1} more` : '', n > 1 ? `${n} cities` : '', C[0]].filter(Boolean)) { at.textContent = t; if (tries()) return; } at.hidden = true; } tries();
        }
        return [line, words, mini];
      } };
  }
});
