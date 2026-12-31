/* Steps, climb, music and films. How to write a widget is at the top of travel.js */
(window.NOW ||= []).push(now => {
  const { el, num, str, list, n0, n1, figure } = now, TAU = Math.PI * 2;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const monthsOf = T => Array.from({ length: 12 }, (_, i) => num(raw(T.months)[i]));
  const raw = a => Array.isArray(a) ? a : []; // list() drops the nulls, and a day or a month that wasn't measured has to keep its place
  const cut = (t, n) => { if (t.length <= n) return t; const a = t.slice(0, n - 1), b = a.replace(/[\s,.:;-]+\S*$/, ''); return (b.length > n * .6 ? b : a.trimEnd()) + '…'; };
  const next = ([v, l], f = n0) => figure(f(v), l, 'next');
  /* The fullest month, if there's more than one to choose from */
  const best = T => { const m = monthsOf(T), some = m.filter(v => v !== null); if (some.length < 2) return null; const top = Math.max(...some); return top > 0 ? [top, `in ${MONTHS[m.indexOf(top)]}, the most`] : null; };
  /* Take ink away along a line or a shape */
  const erase = p => { const g = p.x; g.globalCompositeOperation = 'source-over'; g.fillStyle = g.strokeStyle = '#000'; return g; };

  /* ---------- Steps: a pair of shoe prints. Left is the first half of the year and right the second, heel to toe, with a lug in the tread for
     each day, as big as that day's steps. Smaller widgets have a lug for each week, or each month. ---------- */
  const T_ = [0, .04, .12, .22, .38, .52, .66, .78, .88, .95, 1], OUT = [.42, .24, .17, .16, .17, .1, .03, .03, .12, .28, .5], IN = [.56, .74, .8, .79, .66, .7, .86, .96, .97, .88, .66];
  const along = (a, t) => { let i = 0; while (i < T_.length - 2 && t > T_[i + 1]) i++; const f = Math.max(0, Math.min(1, (t - T_[i]) / (T_[i + 1] - T_[i]))), s = f * f * (3 - 2 * f); return a[i] + (a[i + 1] - a[i]) * (s * .5 + f * .5); };
  function sole(p, x, y, w, h, right, vals, cols, top) { // toes up, in a box w by h
    const X = u => x + (right ? 1 - u : u) * w, Y = t => y + h * (1 - t), rows = Math.ceil(vals.length / cols), step = 1 / rows;
    const g = p.ink(now.SKY, .5); g.beginPath(); for (let i = 0; i <= 60; i++) g.lineTo(X(along(OUT, i / 60)), Y(i / 60)); for (let i = 60; i >= 0; i--) g.lineTo(X(along(IN, i / 60)), Y(i / 60)); g.closePath(); g.save(); g.clip(); g.fill();
    vals.forEach((v, i) => { if (!v) return; const r = Math.floor(i / cols), k = i % cols, t = (r + .5) * step, a = along(OUT, t) + .035, b = along(IN, t) - .035, cw = (b - a) / cols, f = Math.sqrt(Math.min(1, v / top)), lw = cw * w * (.3 + .6 * f), lh = step * h * (.18 + .66 * f), u = right ? b - (k + .5) * cw : a + (k + .5) * cw;
      p.box(now.mark, X(u) - lw / 2, Y(t) - lh / 2, lw, lh, Math.min(lw, lh) * .3, 1); });
    g.restore();
  }
  function tread(T, size) {
    const d = raw(T.days).map(num), m = monthsOf(T), days = n => Array.from({ length: n }, (_, i) => d[i] ?? null), mean = a => { const k = a.filter(v => v !== null); return k.length ? k.reduce((x, y) => x + y, 0) / k.length : null; }, weeks = n => Array.from({ length: n }, (_, i) => mean(d.slice(i * 7, i === 51 ? 366 : i * 7 + 7)));
    /* While the year is young the lugs are bigger, so the first few days show */
    const [all, cols, each] = !d.length ? [m, 1, 'month'] : size === '1x1' ? (d.length <= 84 ? [weeks(12), 1, 'week'] : [m, 1, 'month']) : d.length <= 60 ? [days(60), 3, 'day'] : size === '2x1' ? [weeks(52), 2, 'week'] : d.length <= 184 ? [days(184), 4, 'day'] : [days(366), 7, 'day'];
    return { feet: [all.slice(0, all.length / 2), all.slice(all.length / 2)], cols, each, top: Math.max(1, ...all.map(v => v || 0)) };
  }
  now.widget({
    id: 'steps', shows: 'steps', sizes: ['2x2', '2x1', '1x1'], stain: 1,
    read: c => num(c.totals.steps?.total) !== null ? c.totals.steps : null,
    draw(T, c) {
      const big = c.size === '2x2', pic = el('div', 'feet'), k = tread(T, c.size), late = c.lately(c.data.steps, T.total, v => num(v?.total)), top = best(T);
      pic.setAttribute('role', 'img'); pic.setAttribute('aria-label', `Two shoe prints, with the tread drawn from each ${k.each}'s steps`);
      c.paint(p => {
        const q = now.boxOf(pic);
        if (c.w > 1) { const h = q.h - (big ? 14 : 8), w = h * .385; [0, 1].forEach(i => sole(p, q.x + q.w - w - (1 - i) * w * 1.1, q.y + (i ? 0 : q.h - h), w, h, !!i, k.feet[i], k.cols, k.top)); return; }
        const L = Math.min(q.w * .64, q.h * 1.15), w = Math.min(L * .43, q.h * .49); [0, 1].forEach(i => { const g = p.x; g.save(); g.translate(q.x + (i ? q.w - L : 0), q.y + (i ? q.h - w : 0)); g.rotate(Math.PI / 2); g.translate(0, -L); sole(p, 0, 0, w, L, !!i, k.feet[i], k.cols, k.top); g.restore(); });
      });
      const head = figure(n0(T.total), `${T.total === 1 ? 'step' : 'steps'} ${c.when(T)}`), day = num(T.dailyAverage) ? [T.dailyAverage, 'a day'] : null;
      if (c.w < 2) return [head, pic];
      const more = [day, ...late, late.length ? null : top].filter(Boolean).slice(0, big ? 3 : 1).map(v => next(v));
      return big ? [head, el('div', 'walk', el('div', 'more', ...more), pic)] : [el('div', 'side', head, ...more), pic];
    },
    css: `.w-steps .feet{flex:1;min-height:0;min-width:0}.w-steps[data-size="2x1"]{flex-direction:row}.w-steps .side{display:flex;flex-direction:column;justify-content:space-between;flex:none}.w-steps[data-size="2x1"] .feet{align-self:stretch}
.w-steps[data-size="2x2"]{gap:18px}.w-steps[data-size="2x2"] .big{font-size:88px}.w-steps .walk{flex:1;min-height:0;display:flex;gap:16px}.w-steps .more{display:flex;flex-direction:column;justify-content:flex-end;gap:14px}`,
    cases: { most: { total: 14999999, since: null, until: null, months: Array(12).fill(1249999), dailyAverage: 41095, days: Array.from({ length: 365 }, (_, i) => 30000 + (i * 7919) % 22000) }, least: { total: 1, since: null, until: null, months: [1], dailyAverage: null, days: [1] } },
  });

  /* ---------- Climb: the year as a mountain, a layer for each month, beside the real one nearest in height, both to one scale ---------- */
  const LEFT = [[0, 0], [.1, .13], [.17, .2], [.3, .3], [.36, .4], [.5, .52], [.6, .67], [.74, .77], [.85, .89], [1, 1]], RIGHT = [[1, 1], [.88, .86], [.77, .79], [.62, .6], [.52, .53], [.38, .35], [.24, .25], [.12, .1], [0, 0]], RIB = [[0, 1], [.05, .86], [-.03, .7], [.07, .52], [-.02, .36], [.08, .18], [.02, 0]];
  function mountain(p, x, base, h, half, right, lit, shade, layers = []) {
    const g = p.x, path = pts => { g.beginPath(); pts.forEach(([a, b]) => g.lineTo(a, b)); g.closePath(); };
    const L = LEFT.map(([u, v]) => [x - half * (1 - u), base - h * v]), R = RIGHT.map(([u, v]) => [x + right * (1 - u), base - h * v]), rib = RIB.map(([u, v]) => [x + u * Math.min(half, right), base - h * v]);
    erase(p); path([...L, ...R]); g.fill(); p.ink(now.INKS[lit[0]], lit[1]); path([...L, ...rib]); g.fill(); p.ink(now.INKS[shade[0]], shade[1]); path([...rib.slice().reverse(), ...R]); g.fill();
    if (!layers.length) return; g.save(); path([...L, ...R]); g.clip(); erase(p); g.lineWidth = Math.max(1.8, Math.min(3, h / 90)); g.lineJoin = 'round';
    for (const f of layers) { const y = base - h * f, a = Math.min(5, h * .018); g.beginPath(); for (let u = -1; u <= 1.001; u += .05) g.lineTo(x + u * Math.max(half, right), y + Math.abs(u) * h * .03 + a * Math.sin(u * 17 + f * 23)); g.stroke(); } g.restore();
  }
  now.widget({
    id: 'climb', shows: 'climbed', sizes: ['2x2', '2x1', '1x2', '1x1'], stain: 2,
    read: c => num(c.totals.climbed?.total) !== null ? c.totals.climbed : null,
    draw(T, c) {
      const feet = /^mi/.test(now.config.units.distance), k = feet ? 3.28084 : 1, say = m => n0(m * k), unit = v => feet ? (Math.round(v * k) === 1 ? 'foot' : 'feet') : Math.round(v) === 1 ? 'metre' : 'metres';
      const name = str(T.peak?.name, 60), P = name && num(T.peak.metres) > 0 ? { name, m: T.peak.metres } : null, big = c.size === '2x2', times = P && T.total >= P.m * 1.25 ? T.total / P.m : 0;
      const top = Math.max(T.total, P?.m || 0, 1), sum = monthsOf(T).reduce((a, v) => a + (v || 0), 0), layers = []; let up = 0; for (const v of monthsOf(T)) if (v) { up += v; if (up < sum * .995) layers.push(up / sum); }
      const pic = el('div', 'range'), tag = P && big ? el('p', 'tag2', el('span', '', P.name), ' ', el('span', '', `${say(P.m)} ${unit(P.m)}`)) : null, at = c.size === '2x1' ? { x: .26, me: .67 } : { x: .23, me: .65 };
      pic.setAttribute('role', 'img'); pic.setAttribute('aria-label', `A mountain ${say(T.total)} ${unit(T.total)} high, with a layer for each month${P ? `, beside ${P.name}, ${say(P.m)} ${unit(P.m)}` : ''}`);
      const room = big ? 46 : 0; if (tag) { tag.style.left = at.x * 100 + '%'; tag.style.bottom = `calc((100% - ${room}px) * ${P.m / top} + 6px)`; pic.append(tag); }
      c.paint((p, q) => {
        const b = now.boxOf(pic), I = { far: ['sky', .35], face: ['land', .45], shade: ['land', 1], ...now.inks.peak }, h = b.h - room, x = b.x, w = b.w, half = m => Math.min(w * (c.size === '2x1' ? .5 : .58), h * 1.05) * (.45 + .55 * m / top);
        if (P) mountain(p, x + w * at.x, b.y + b.h, h * P.m / top, Math.min(half(P.m), w * at.x), half(P.m), I.far, [I.far[0], Math.min(1, I.far[1] + .4)]);
        if (T.total > 0) mountain(p, x + w * at.me, b.y + b.h, Math.max(3, h * T.total / top), Math.min(half(T.total), w * (P ? at.me - .19 : at.me)), Math.min(half(T.total), w * (1 - at.me)), I.face, I.shade, layers);
      });
      const head = figure(say(T.total), `${unit(T.total)} climbed ${c.when(T)}`), late = c.lately(c.data.climbed?.metres, T.total)[0], ratio = times ? figure(n1(times), `times ${P.name}`, 'next') : null, other = P ? figure(`${say(P.m)} ${feet ? 'ft' : 'm'}`, P.name, 'next') : null, month = late || best(T);
      if (big) return [el('div', 'heads', head, ratio || (month ? figure(say(month[0]), month[1], 'next') : null)), pic];
      if (c.size === '2x1') return [el('div', 'side', head, ratio || other), pic];
      return c.h > 1 ? [head, ratio || other, pic] : [head, pic];
    },
    css: `.w-climb .range{position:relative;flex:1;min-height:0;min-width:0}.w-climb .tag2{position:absolute;transform:translateX(-50%);text-align:center;width:max-content;max-width:42%;text-wrap:balance}.w-climb .tag2 span{display:block}
.w-climb .heads{display:flex;justify-content:space-between;gap:16px;align-items:last baseline}.w-climb[data-size="2x2"] .big{font-size:72px}.w-climb .heads .next{align-self:flex-start}
.w-climb[data-size="2x1"]{flex-direction:row}.w-climb .side{display:flex;flex-direction:column;justify-content:space-between;flex:0 0 40%}
@media(max-width:619px){.w-climb .side{flex-basis:47%}.w-climb[data-size="2x2"] .big{font-size:60px}}`,
    cases: { most: { total: 14980, since: null, until: null, months: [900, 1100, 1300, 1250, 1400, 1500, 1600, 1130, 1200, 1300, 1100, 1200], peak: { name: 'Mount Everest', metres: 8849 } }, least: { total: 1, since: null, until: null, months: [1], peak: null } },
  });

  /* ---------- Music: a record. Each month is a band on it, as wide as its hours, from the edge in. The cover of the last song is the label. ---------- */
  function record(p, x, y, R, months, art) {
    const g = p.x, core = R * .36, sum = months.reduce((a, b) => a + b, 0); p.bare(x - R, y - R, 2 * R, 2 * R, R); p.disc(now.mark, x, y, R, 1);
    for (const a of [-1.05, 2.09]) { erase(p); g.beginPath(); g.moveTo(x, y); g.arc(x, y, R - 3, a, a + .5); g.closePath(); g.fill(); p.ink(now.mark, .55); g.fill(); }
    let r = R; erase(p); months.forEach((v, i) => { const was = r; r -= (R - core) * v / (sum || 1); g.lineWidth = 1.1; for (let s = was - 5; s > r + 4; s -= 5) { g.globalAlpha = .45; g.beginPath(); g.arc(x, y, s, 0, TAU); g.stroke(); } g.globalAlpha = 1; if (i < months.length - 1) { g.lineWidth = Math.max(2.4, R / 38); g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); } });
    p.bare(x - core, y - core, core * 2, core * 2, core); const c = core - Math.max(2.5, R / 40);
    if (art) now.halftone(p, art, { x: x - c, y: y - c, w: 2 * c, h: 2 * c }, c); else p.disc(now.SUN, x, y, c, 1);
    const hole = Math.max(3, R * .045); p.bare(x - hole, y - hole, hole * 2, hole * 2, hole);
  }
  /* The top half of one, standing on the bottom of a box */
  function rising(p, b, months, art) { const R = Math.min(b.w / 2, b.h), g = p.x; if (R < 12) return; g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip(); record(p, b.x + b.w / 2, b.y + b.h, R, months, art); g.restore(); }
  const song = c => { const M = c.data.music, title = str(M?.track, 120); const on = String(M?.playedAt || '').slice(0, 10); return title && (now.isDay(on) ? on.slice(0, 4) === c.year : c.current) ? { title: title.length > 48 ? title.slice(0, 46).replace(/\s+\S*$/, '') + '…' : title, by: str(M.artist, 60), href: now.safe(M.url, 'music'), art: now.safe(M.artworkUrl, 'art') } : null; };
  now.widget({
    id: 'music', shows: 'music', sizes: ['2x1', '2x2', '1x1'], stain: 3,
    read: c => num(c.totals.music?.total) !== null ? { T: c.totals.music, song: song(c), artists: list(c.data.music?.topArtists).map(a => str(a?.name, 80)).filter(Boolean) } : null,
    draw({ T, song: S, artists }, c) {
      const big = c.size === '2x2', months = monthsOf(T).filter(v => v > 0), art = S?.art ? now.photo(S.art) : null, top = c.lately(c.data.music?.hours, T.total)[0] || best(T), pic = el('div', 'disc'), half = c.w < 2 || big || artists.length;
      c.paint(p => { const b = now.boxOf(pic); if (half) return rising(p, b, months, art); const R = Math.min(b.w, b.h) / 2; record(p, b.x + b.w - R, b.y + R, R, months, art); });
      const head = figure(n1(T.total), `${T.total === 1 ? 'hour' : 'hours'} of music ${c.when(T)}`), month = top ? next(top, n1) : null; if (c.w < 2) return [head, pic]; if (big && T.total >= 1000) head.classList.add('long');
      const last = S ? el('div', 'last-song', el('p', '', 'Last played'), el('p', 'name', now.linked(cut(S.title, big ? (c.cols < 6 ? 28 : 36) : c.cols < 6 ? 18 : 21), S.href)), S.by ? el('p', '', cut(S.by, c.cols < 6 ? 20 : 26)) : null) : null;
      const names = artists.length ? el('div', '', el('p', '', 'Most played, all time'), el('ol', '', ...artists.slice(0, big ? 4 : 3).map(a => el('li', '', cut(a, c.cols > 4 ? (big ? 20 : 17) : 14))))) : null;
      return big ? [el('div', 'words', el('div', 'col', head, last || (names ? month : null)), el('div', 'col', names || month, last && names ? month : null)), pic] : [el('div', 'col', head, last || month), el('div', names ? 'col right' : 'col right all', pic, names)];
    },
    css: `.w-music .disc{flex:1;min-height:0;align-self:stretch}.w-music .col{display:flex;flex-direction:column;justify-content:space-between;gap:6px;min-width:0}.w-music .name{font:500 19px/1.2 var(--serif);text-wrap:balance;overflow-wrap:anywhere}
.w-music[data-size="2x1"]{flex-direction:row;gap:14px}.w-music[data-size="2x1"] .col{flex:1}.w-music[data-size="2x1"] .right{flex:0 0 172px;gap:8px}.w-music li{font:500 17px/1.25 var(--serif);white-space:nowrap}.w-music[data-size="2x1"] .name{white-space:nowrap}
.w-music[data-size="2x2"]{gap:14px}.w-music[data-size="2x2"] .big{font-size:72px}.w-music[data-size="2x2"] .long .big{font-size:60px}.w-music .words{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.w-music .words .col{gap:14px}.w-music .words li{font-size:19px}
@media(max-width:1179px){.w-music .name{font-size:17px}.w-music li,.w-music .words li{font-size:15px}.w-music[data-size="2x1"]{line-height:1.2;gap:10px}.w-music[data-size="2x1"] .col{gap:3px}.w-music[data-size="2x1"] .right{flex-basis:142px;gap:6px}.w-music[data-size="2x2"] .big{font-size:56px}.w-music[data-size="2x2"] .long .big{font-size:48px}}`,
    cases: { most: { T: { total: 2184.6, since: null, until: null, months: [180, 170, 190, 200, 150, 160, 210, 190, 170, 180, 190, 194] }, song: { title: 'An Extremely Long Song Title That Keeps on Going…', by: 'The Longest Invented Orchestra of the North', href: 'https://music.apple.com/' }, artists: ['The Longest Invented Orchestra of the North', 'Made Up Trio', 'Nobody Real', 'Sample Choir'] }, least: { T: { total: 0, since: null, until: null, months: [0] }, song: null, artists: [] } },
  });

  /* ---------- Films: a cinema. A seat is taken for each film, and what's been on is up on the screen. ---------- */
  const stars = n => { const e = el('span', '', '★'.repeat(Math.floor(n)) + (n % 1 ? '½' : '')); e.setAttribute('aria-hidden', 'true'); return e; };
  function seats(p, q, count) {
    let s = 30, cols, rows; do { s -= .5; cols = Math.floor(q.w / s); rows = Math.max(1, Math.floor(q.h / (s * 1.02))); } while (cols * rows < count && s > 4);
    const g = p.x, dx = q.w / cols, dy = q.h / rows, all = []; for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) all.push({ x: q.x + (k + .5) * dx, y: q.y + (r + 1) * dy, d: Math.hypot((k - (cols - 1) / 2) , (r - (rows - 1) / 2) * 1.9) + k * 1e-4 });
    all.sort((a, b) => a.d - b.d).forEach((z, i) => { const w = s * .78, h = s * .5, taken = i < count, shape = () => { g.beginPath(); g.roundRect(z.x - w / 2, z.y - h, w, h, [s * .2, s * .2, s * .06, s * .06]); g.fill(); }; erase(p); shape(); if (taken) { g.beginPath(); g.arc(z.x, z.y - h - s * .16, s * .21, 0, TAU); g.fill(); } else { p.ink(now.mark, .72); shape(); } });
  }
  now.widget({
    id: 'films', shows: 'films', sizes: ['2x1', '1x1', '1x2'], stain: 5,
    read: c => num(c.totals.films?.total) !== null ? { T: c.totals.films, seen: list(c.data.films?.recent).filter(f => str(f?.title, 200) && String(f.watchedOn || '').slice(0, 4) === c.year).map(f => ({ title: str(f.title, 90), stars: num(f.rating), url: now.safe(f.url, 'film') })) } : null,
    draw({ T, seen }, c) {
      const rows = c.size === '1x1' ? [] : seen.slice(0, c.size === '2x1' && c.cols > 4 ? 4 : 3), screen = el('div', 'screen', figure(n0(T.total), `${T.total === 1 ? 'film' : 'films'} watched ${c.when(T)}`)), room = el('div', 'room');
      if (rows.length === 1) { const [f] = rows, n = Math.round(Math.min(5, f.stars || 0) * 2) / 2; screen.classList.add('only'); screen.append(el('div', 'seen', el('p', 'name', now.linked(cut(f.title, 44), f.url)), n ? el('p', '', el('span', 'sr', `${n} out of 5 stars`), stars(n)) : null)); }
      else if (rows.length) screen.append(el('ul', '', ...rows.map(f => { const n = Math.round(Math.min(5, f.stars || 0) * 2) / 2, m = n ? el('span', 'stars', el('span', 'sr', `${n} out of 5 stars`), stars(n)) : null; return el('li', '', el('span', 'title', now.linked(cut(f.title, c.cols > 4 ? (n > 4 ? 17 : 22) : c.h > 1 ? 18 : n > 4 ? 12 : n ? 17 : 23), f.url)), m); })));
      room.setAttribute('role', 'img'); room.setAttribute('aria-label', `A cinema with ${n0(T.total)} ${T.total === 1 ? 'seat' : 'seats'} taken`);
      c.paint((p, q) => {
        const e = c.cols < 6 ? 14 : 17, b = now.boxOf(screen); p.box(now.mark, q.x + e, q.y + e, q.w - 2 * e, q.h - 2 * e, 12, 1); p.bare(b.x, b.y, b.w, b.h, 8); // clear of the glass's rounded edge, which would smear it
        seats(p, now.boxOf(room), T.total);
      });
      return [screen, room];
    },
    css: `.w-films{padding:22px;gap:9px}.w-films .screen{flex:none;padding:7px 8px;display:flex;justify-content:space-between;gap:20px;min-height:58%}.w-films .room{flex:1;min-height:0}.w-films .figure{flex:none}.w-films[data-size="1x1"] .figure{flex:1}
.w-films ul{min-width:0;flex:0 1 auto;display:flex;flex-direction:column;gap:4px;padding-top:4px}.w-films li{display:flex;justify-content:space-between;align-items:center;gap:12px}.w-films .title,.w-films .stars{white-space:nowrap}
.w-films .seen{max-width:200px}.w-films .name{font:500 20px/1.15 var(--serif);text-wrap:balance;margin:3px 0 4px;overflow-wrap:anywhere}.w-films[data-size="1x2"] .screen{flex-direction:column}.w-films[data-size="1x2"] .title{white-space:normal}.w-films[data-size="1x2"] li{flex-direction:column;align-items:flex-start;gap:0}
@media(max-width:1179px){.w-films{padding:18px;gap:7px}.w-films .screen{padding:5px 6px;gap:12px}.w-films .name{font-size:18px}.w-films li{gap:8px}.w-films[data-size="2x1"] .figure:not(:last-child){width:104px}}`,
    cases: { lopsided: { T: { total: 1, since: null, until: null }, seen: [{ title: 'The Slow Ferry to an Invented Island', stars: 2.5 }] }, sixty: { T: { total: 60, since: null, until: null }, seen: [{ title: 'The Extraordinarily Long Title of an Invented Film, Part Two', stars: 5 }, { title: 'Salt Marsh', stars: 4 }, { title: 'Two Tickets to Nowhere', stars: null }, { title: 'A Kiln in Winter', stars: 3.5 }] }, most: { T: { total: 365, since: null, until: null }, seen: [] }, least: { T: { total: 1, since: null, until: null }, seen: [{ title: 'Salt Marsh', stars: 4.5 }] } },
  });
});
