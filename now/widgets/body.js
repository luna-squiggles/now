/* Steps, climb, the hottest and coldest days, rain, heart rate, music, the most played song and films. How to write a widget is at the top of travel.js */
(window.NOW ||= []).push(now => {
  const { el, num, str, list, n0, n1, stat } = now, TAU = Math.PI * 2;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const monthsOf = T => Array.from({ length: 12 }, (_, i) => num(raw(T.months)[i]));
  const raw = a => Array.isArray(a) ? a : []; // list() drops the nulls, and a day or a month that wasn't measured has to keep its place
  /* Names are never cut short. As many as go in so many lines, at about so many letters to a line, and always at least one */
  const fits = (a, wide, lines) => { let n = 0; return a.filter((t, i) => (n += Math.ceil(t.length / wide)) <= lines || !i); };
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
    const [all, cols, each] = !d.length ? [m, 1, 'month'] : d.length <= 14 ? [days(14), 1, 'day'] : size === '1x1' ? (d.length <= 84 ? [weeks(12), 1, 'week'] : [m, 1, 'month']) : d.length <= 60 ? [days(60), 3, 'day'] : size === '2x1' ? [weeks(52), 2, 'week'] : d.length <= 184 ? [days(184), 4, 'day'] : [days(366), 7, 'day'];
    if (d.filter(Boolean).length < 3) all.fill(null); // one or two by themselves only look like a stain
    return { feet: [all.slice(0, all.length / 2), all.slice(all.length / 2)], cols, each, top: Math.max(1, ...all.map(v => v || 0)) };
  }
  now.widget({
    id: 'steps', shows: 'steps', sizes: { any: ['2x1'], 2: ['2x1', '1x1'] }, stain: 1,
    read: c => num(c.totals.steps?.total) ? c.totals.steps : null,
    draw(T, c) {
      const pic = el('div', 'feet'), k = tread(T, c.size);
      pic.setAttribute('role', 'img'); pic.setAttribute('aria-label', `Two shoe prints, with the tread drawn from each ${k.each}'s steps`);
      c.paint(p => {
        const q = now.boxOf(pic);
        if (c.w > 1) { const h = Math.min(q.h - 4, (q.w - 6) / .81), w = h * .385; [0, 1].forEach(i => sole(p, q.x + q.w - w - (1 - i) * w * 1.1, q.y + (i ? 0 : q.h - h), w, h, !!i, k.feet[i], k.cols, k.top)); return; }
        const L = Math.min(q.w * .64, q.h * 1.15), w = Math.min(L * .43, q.h * .49); [0, 1].forEach(i => { const g = p.x; g.save(); g.translate(q.x + (i ? q.w - L : 0), q.y + (i ? q.h - w : 0)); g.rotate(Math.PI / 2); g.translate(0, -L); sole(p, 0, 0, w, L, !!i, k.feet[i], k.cols, k.top); g.restore(); });
      });
      return [stat('Steps', n0(T.total), num(T.dailyAverage) && T.dailyAverage < T.total ? `${n0(T.dailyAverage)} a day` : null), pic];
    },
    css: `.w-steps .feet{flex:1;min-height:0;min-width:0}.w-steps[data-size="2x1"]{flex-direction:row}`,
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
    id: 'climb', shows: 'climbed', sizes: ['2x1', '1x1'], stain: 2,
    read: c => num(c.totals.climbed?.total) ? c.totals.climbed : null,
    draw(T, c) {
      const feet = /^mi/.test(now.config.units.distance), k = feet ? 3.28084 : 1, say = m => n0(m * k), unit = v => feet ? (Math.round(v * k) === 1 ? 'foot' : 'feet') : Math.round(v) === 1 ? 'metre' : 'metres', short = feet ? 'ft' : 'm';
      const name = str(T.peak?.name, 60), P = name && num(T.peak.metres) > 0 ? { name, m: T.peak.metres } : null, times = P ? T.total / P.m : 0;
      const top = Math.max(T.total, P?.m || 0, 1), sum = monthsOf(T).reduce((a, v) => a + (v || 0), 0), layers = []; let up = 0; for (const v of monthsOf(T)) if (v) { up += v; if (up < sum * .995) layers.push(up / sum); }
      const pic = el('div', 'range'), at = { x: .26, me: .67 };
      pic.setAttribute('role', 'img'); pic.setAttribute('aria-label', `A mountain ${say(T.total)} ${unit(T.total)} high, with a layer for each month${P ? `, beside ${P.name}, ${say(P.m)} ${unit(P.m)}` : ''}`);
      c.paint((p, q) => {
        const b = now.boxOf(pic), I = { far: ['sky', .35], face: ['land', .45], shade: ['land', 1], ...now.inks.peak }, h = b.h, x = b.x, w = b.w, half = m => Math.min(w * .5, h * 1.05) * (.45 + .55 * m / top);
        if (P) mountain(p, x + w * at.x, b.y + b.h, h * P.m / top, Math.min(half(P.m), w * at.x), half(P.m), I.far, [I.far[0], Math.min(1, I.far[1] + .4)]);
        if (T.total > 0) mountain(p, x + w * at.me, b.y + b.h, Math.max(3, h * T.total / top), Math.min(half(T.total), w * (P ? at.me - .19 : at.me)), Math.min(half(T.total), w * (1 - at.me)), I.face, I.shade, layers);
      });
      return [stat('Climbed', say(T.total), c.w < 2 || !P ? null : times >= 1.05 ? `${n1(times)}x ${P.name}` : times > .8 ? `As high as ${P.name}` : null, short), pic];
    },
    css: `.w-climb .range{flex:1;min-height:0;min-width:0}.w-climb[data-size="2x1"]{flex-direction:row}.w-climb[data-size="2x1"] .stat{flex:0 0 46%}`,
    cases: { most: { total: 14980, since: null, until: null, months: [900, 1100, 1300, 1250, 1400, 1500, 1600, 1130, 1200, 1300, 1100, 1200], peak: { name: 'Mount Everest', metres: 8849 } }, least: { total: 1, since: null, until: null, months: [1], peak: null } },
  });

  /* ---------- The hottest and coldest days: an ice lolly that didn't make it, and a snowman who's doing fine ---------- */
  const lolly = (p, x, y, h) => { // x is its middle, y the ground
    const w = h * .44, top = y - h, low = y - h * .36, g = p.ink(now.mark, 1);
    g.beginPath(); g.ellipse(x, y - h * .045, h * .36, h * .05, 0, 0, TAU); g.fill(); g.fillRect(x - w * .11, low, w * .22, h * .33);
    const body = () => { g.beginPath(); g.moveTo(x - w / 2, low); g.lineTo(x - w / 2, top + w / 2); g.arc(x, top + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w / 2, low + h * .1); g.quadraticCurveTo(x + w * .38, low + h * .17, x + w * .27, low + h * .08); g.quadraticCurveTo(x + w * .2, low - h * .02, x + w * .08, low + h * .03); g.quadraticCurveTo(x - w * .02, low + h * .05, x - w * .12, low + h * .15); g.quadraticCurveTo(x - w * .24, low + h * .22, x - w * .32, low + h * .1); g.closePath(); };
    erase(p); body(); g.fill(); p.ink(now.mark, 1); body(); g.fill(); erase(p); const r = w * .1; for (const k of [-.2, .2]) { g.beginPath(); g.roundRect(x + k * w - r / 2, top + w * .42, r, h * .27, r / 2); g.fill(); }
    p.ink(now.mark, 1); g.beginPath(); g.ellipse(x - w * .1, low + h * .27, w * .07, h * .035, 0, 0, TAU); g.fill();
  };
  const snowman = (p, x, y, h) => {
    const R = h * .27, r = h * .19, Y = y - R * .96, H = Y - R * .8 - r * .72, g = p.ink(now.mark, 1), line = Math.max(1.8, h * .045); g.lineWidth = line; g.lineCap = g.lineJoin = 'round';
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x + s * R * .8, Y - R * .35); g.lineTo(x + s * R * 1.5, Y - R * 1.0); g.moveTo(x + s * R * 1.24, Y - R * .76); g.lineTo(x + s * R * 1.56, Y - R * .62); g.stroke(); }
    for (const [cy, q] of [[Y, R], [H, r]]) { erase(p); g.beginPath(); g.arc(x, cy, q, 0, TAU); g.fill(); p.disc(now.mark, x, cy, q, .22); p.ink(now.mark, 1); g.beginPath(); g.arc(x, cy, q - line / 2, 0, TAU); g.stroke(); }
    const dot = (a, b, q) => { g.beginPath(); g.arc(a, b, q, 0, TAU); g.fill(); }; for (const s of [-1, 1]) dot(x + s * r * .36, H - r * .1, h * .026); dot(x, Y - R * .34, h * .03); dot(x, Y + R * .16, h * .03);
    g.beginPath(); g.moveTo(x, H + r * .1); g.lineTo(x + r * .95, H + r * .34); g.lineTo(x, H + r * .46); g.fill(); g.fillRect(x - r * 1.15, H - r * 1.02, r * 2.3, h * .055); g.fillRect(x - r * .68, H - r * 1.95, r * 1.36, r);
  };
  now.widget({
    id: 'weather', shows: 'weather', sizes: ['1x1', '2x1'], stain: 5,
    read: c => { const W = c.totals.weather, ok = q => num(q?.temp) !== null; return ok(W?.hottest) && ok(W?.coldest) ? W : null; },
    draw(W, c) {
      const says = q => `${now.deg(q.temp)}°`.replace('-', '\u2212'), told = q => `${says(q)}${str(q.city) ? ' in ' + str(q.city, 60) : ''}${now.isDay(q.date) ? ' on ' + now.niceDay(q.date) : ''}`, one = now.deg(W.hottest.temp) === now.deg(W.coldest.temp);
      const day = q => { const pic = el('span', 'pic'), e = el('div', 'day', el('p', 'value', el('span', 'big', says(q))), el('p', 'label city', str(q.city, 60))); e.append(pic); return [e, pic]; };
      const [hot, sun] = day(W.hottest), [cold, ice] = one ? [null, null] : day(W.coldest), box = el('div', `days${one ? ' one' : ''}`, hot, cold), a = el('span', 'sr', `The hottest was ${told(W.hottest)}, and the coldest ${told(W.coldest)}`);
      c.paint(p => {
        if (one) { const b = now.boxOf(sun), h = Math.min(b.h, b.w * .5); lolly(p, b.x + b.w - h * 1.55, b.y + b.h, h); return snowman(p, b.x + b.w - h * .46, b.y + b.h, h); }
        /* Each stands on the floor beside its city, or on the name if that's a long one */
        for (const [f, e, pic] of [[lolly, hot, sun], [snowman, cold, ice]]) { const b = now.boxOf(pic), r = document.createRange(), name = e.querySelector('.city'); r.selectNodeContents(name); const t = now.boxOf(r), h = Math.min(b.h, b.w * 1.1), on = t.x + t.w > b.x + b.w - h * .9 - 3 ? t.y - 1 : b.y + b.h - (f === lolly && c.w < 2 ? 7 : 2); f(p, b.x + b.w - h * .42, on, Math.min(h, on - b.y - 1)); }
      });
      return [el('div', 'stat', el('p', 'label', 'Hot and cold')), a, box];
    },
    css: `.w-weather .days{flex:1;min-height:0;display:grid;grid-template-rows:1fr 1fr;gap:6px}.w-weather .day{position:relative;min-width:0;min-height:0;display:flex;flex-direction:column;justify-content:flex-end}.w-weather .value{font-size:32px;margin:0}.w-weather .city{line-height:1.15}.w-weather .pic{position:absolute;inset:0 0 0 40%}
.tight .w-weather .value{font-size:28px}.tiny .w-weather .value{font-size:25px}.roomy .w-weather .value{font-size:46px}.tiny .w-weather .days{gap:3px}
.w-weather[data-size="2x1"] .days{grid-template-rows:none;grid-template-columns:1fr 1fr;gap:24px}.w-weather .days.one{display:flex}.w-weather .one .day{flex:1;justify-content:flex-start}.w-weather .one .pic{position:static;flex:1;min-height:0;margin-top:8px}`,
    cases: { same: { hottest: { temp: 4, city: 'Busan' }, coldest: { temp: 4, city: 'Busan' } }, near: { hottest: { temp: 6, city: 'Busan' }, coldest: { temp: -1, city: 'Busan' } }, long: { hottest: { temp: 47, city: 'San Pedro de Atacama' }, coldest: { temp: -41, city: 'Longyearbyen' } } },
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
  /* The last song played is only true now. The artists are from all time, so they say so */
  const song = c => { const M = c.live ? c.data.music : null, title = str(M?.track, 120); return title ? { title, by: str(M.artist, 60), href: now.safe(M.url, 'music'), art: now.safe(M.artworkUrl, 'art') } : null; };
  now.widget({
    id: 'music', shows: 'music', sizes: { any: ['2x1'], 2: ['2x1', '1x1'] }, stain: 3,
    read: c => { const T = num(c.totals.music?.total) >= .5 ? c.totals.music : null, S = song(c), artists = list(c.data.music?.topArtists).map(a => str(a?.name, 80)).filter(Boolean); return T || artists.length || S ? { T, song: S, artists } : null; },
    draw({ T, song: S, artists }, c) {
      const months = T ? monthsOf(T).filter(v => v > 0) : [], art = S?.art ? now.photo(S.art) : null, pic = el('div', 'disc'), wide = c.w > 1;
      c.paint(p => { const b = now.boxOf(pic); if (!wide) return rising(p, b, months, art); const R = Math.min(b.w, b.h) / 2; record(p, b.x + b.w - R, b.y + b.h / 2, R, months, art); });
      const names = (a, n) => el('ol', 'names', ...fits(a.slice(0, n), wide ? 17 : 13, n + 1).map(t => el('li', '', t)));
      const words = T ? stat('Music', n0(T.total), null, Math.round(T.total) === 1 ? 'hour' : 'hours') : artists.length ? el('div', 'stat', el('p', 'label', 'Top artists'), names(artists, wide ? 3 : 2)) : el('div', 'stat', el('p', 'label', 'Last played'), el('p', 'names', now.linked(S.title, S.href)), S.by ? el('p', 'line', S.by) : null);
      return [words, pic];
    },
    css: `.w-music .disc{flex:1;min-height:0;min-width:0;align-self:stretch}.w-music .names{font:500 1.35em/1.22 var(--serif);margin:5px 0 3px}.w-music[data-size="2x1"]{flex-direction:row}.w-music[data-size="2x1"] .names{max-width:11em}`,
    cases: { artists: { T: null, song: null, artists: ['The Invented Band', 'Made Up Trio', 'Nobody Real'] }, played: { T: null, song: { title: 'An Extremely Long Song Title That Keeps on Going', by: 'The Longest Invented Orchestra', href: 'https://music.apple.com/' }, artists: [] }, most: { T: { total: 2184.6, since: null, until: null, months: [180, 170, 190, 200, 150, 160, 210, 190, 170, 180, 190, 194] }, song: { title: 'An Extremely Long Song Title That Keeps on Going…', by: 'The Longest Invented Orchestra of the North', href: 'https://music.apple.com/' }, artists: ['The Longest Invented Orchestra of the North', 'Made Up Trio', 'Nobody Real', 'Sample Choir'] }, least: { T: { total: 1, since: null, until: null, months: [1] }, song: null, artists: [] } },
  });

  /* A picture of its own, beside the words if there's width for it and under them if not */
  const art = say => { const e = el('div', 'art'); e.setAttribute('role', 'img'); e.setAttribute('aria-label', say); return e; };
  const beside = id => `.w-${id} .art{flex:1;min-height:0;min-width:0}.w-${id}[data-size="2x1"]{flex-direction:row}.w-${id}[data-size="2x1"] .art{flex:0 1 50%;margin-left:auto}`;

  /* ---------- Rainy days: wellies in a puddle ---------- */
  const welly = (p, x, y, h, tone) => { // x is its heel, y the ground
    const g = p.x, w = h * .4, path = () => { g.beginPath(); g.moveTo(x + w * .06, y - h); g.lineTo(x + w * 1.0, y - h); g.lineTo(x + w * 1.0, y - h * .46); g.bezierCurveTo(x + w * 1.1, y - h * .33, x + w * 1.95, y - h * .38, x + w * 1.95, y - h * .06); g.lineTo(x + w * 1.95, y); g.lineTo(x, y); g.lineTo(x, y - h * .2); g.closePath(); };
    erase(p); g.lineJoin = 'round'; g.lineWidth = Math.max(3, h * .09); path(); g.stroke(); g.fill(); p.ink(now.mark, tone); path(); g.fill();
    erase(p); const t = Math.max(1.6, h * .05); g.fillRect(x - 1, y - h * .8, w * 1.1, t); g.fillRect(x - 1, y - h * .13, w * 2, t);
  };
  const drop = (p, x, y, r) => { const g = p.ink(now.mark, 1); g.beginPath(); g.moveTo(x, y - r * 2.1); g.quadraticCurveTo(x + r * 1.05, y - r * .6, x + r * .95, y + r * .1); g.arc(x, y + r * .1, r * .95, 0, Math.PI); g.quadraticCurveTo(x - r * 1.05, y - r * .6, x, y - r * 2.1); g.fill(); };
  now.widget({
    id: 'rain', shows: 'weather', sizes: ['1x1', '2x1'], stain: 2,
    read: c => num(c.totals.weather?.rainyDays) > 0 ? c.totals.weather.rainyDays : null,
    draw(n, c) {
      const a = art('Wellies in a puddle');
      c.paint(p => {
        const b = now.boxOf(a), h = Math.min(b.h * .92, b.w * .54, 140); if (h < 18) return; const mid = b.x + b.w - Math.min(b.w / 2, h * .98), floor = b.y + b.h - h * .15, g = p.ink(now.mark, .42), r = Math.max(2.4, h * .065);
        g.beginPath(); g.ellipse(mid, floor, h * .95, h * .14, 0, 0, TAU); g.fill();
        welly(p, mid - h * .12, floor - h * .04, h * .9, 1); welly(p, mid - h * .66, floor + h * .04, h * .9, 1);
        for (const [dx, dy] of [[-.84, .74], [-.8, .3], [.46, .84], [.8, .72], [.62, .46]]) drop(p, mid + dx * h, floor - dy * h, r);
      });
      return [stat('Rainy days', n0(n)), a];
    },
    css: beside('rain'), cases: { one: 1, most: 365 },
  });

  /* ---------- Heart rate: a heart, and the beat going through it. What it is now if that's known, and otherwise the year's peak ---------- */
  now.widget({
    id: 'heart', shows: 'heart', sizes: ['1x1', '2x1'], stain: 0,
    read: c => { const at = c.live ? num(c.data.heart?.now) : null, peak = num(c.totals.heart?.peak); return at > 0 || peak > 0 ? { at: at > 0 ? at : null, peak: peak > 0 ? peak : null } : null; },
    draw({ at, peak }, c) {
      const a = art('A heart, with a beat going through it');
      c.paint(p => {
        const b = now.boxOf(a), h = Math.min(b.h, b.w * .62, 150), w = h * 1.12; if (h < 18) return; const x = b.x + b.w / 2, y = b.y + b.h - h * .5, g = p.x, t = Math.max(2.6, h * .065), e = w * .5;
        const beat = () => { g.beginPath(); g.moveTo(b.x + t, y); for (const [dx, dy] of [[-.56, 0], [-.4, 0], [-.34, -.07], [-.27, 0], [-.18, 0], [-.07, -.15], [.06, .18], [.15, 0], [.56, 0]]) g.lineTo(x + dx * e * 1.5, y + dy * h); g.lineTo(b.x + b.w - t, y); g.stroke(); };
        const shape = k => { const T = y - h * .5 * k, B = y + h * .5 * k, s = w * .5 * k; g.beginPath(); g.moveTo(x, B); g.bezierCurveTo(x - s * .5, B - h * .24 * k, x - s, y + h * .1, x - s, y - h * .16); g.bezierCurveTo(x - s, T - h * .05, x - s * .22, T - h * .08, x, y - h * .26); g.bezierCurveTo(x + s * .22, T - h * .08, x + s, T - h * .05, x + s, y - h * .16); g.bezierCurveTo(x + s, y + h * .1, x + s * .5, B - h * .24 * k, x, B); g.closePath(); };
        g.lineCap = g.lineJoin = 'round'; p.ink(now.mark, 1); g.lineWidth = t; beat(); erase(p); g.lineWidth = t * 1.6; shape(1); g.stroke(); g.fill(); p.ink(now.mark, 1); shape(1); g.fill(); g.save(); shape(1); g.clip(); erase(p); g.lineWidth = t * .9; beat(); g.restore();
      });
      return [at ? stat('Heart rate', n0(at), peak >= at ? `${n0(peak)} peak` : null, 'bpm') : stat('Heart rate', n0(peak), null, 'peak'), a];
    },
    css: beside('heart'), cases: { now: { at: 61, peak: null }, both: { at: 104, peak: 199 }, peak: { at: null, peak: 199 } },
  });

  /* ---------- Most played: a tape that's been played until it came out. It's from all time, like the top artists, so it doesn't give a number ---------- */
  const cassette = (p, x, y, w) => { // its top left
    const h = w * .62, g = p.x, hole = (k, r) => { g.beginPath(); g.arc(x + w * k, y + h * .5, r, 0, TAU); g.fill(); };
    erase(p); g.beginPath(); g.roundRect(x - 2, y - 2, w + 4, h + 4, w * .08); g.fill(); p.ink(now.mark, 1); g.beginPath(); g.roundRect(x, y, w, h, w * .07); g.fill();
    erase(p); g.beginPath(); g.roundRect(x + w * .1, y + h * .12, w * .8, h * .58, w * .035); g.fill(); p.ink(now.mark, 1); g.fillRect(x + w * .18, y + h * .2, w * .64, Math.max(1.4, h * .045));
    g.beginPath(); g.roundRect(x + w * .2, y + h * .32, w * .6, h * .34, h * .17); g.fill(); erase(p); hole(.34, h * .11); hole(.66, h * .11); g.fillRect(x + w * .44, y + h * .42, w * .12, h * .15);
    g.beginPath(); g.moveTo(x + w * .27, y + h); g.lineTo(x + w * .31, y + h * .8); g.lineTo(x + w * .69, y + h * .8); g.lineTo(x + w * .73, y + h); g.lineTo(x + w * .69, y + h); g.lineTo(x + w * .66, y + h * .855); g.lineTo(x + w * .34, y + h * .855); g.lineTo(x + w * .31, y + h); g.closePath(); g.fill();
  };
  now.widgets(c => {
    const S = c.data.music?.topSong, title = str(S?.track, 120), long = title.length > 26;
    return [{
      id: 'song', shows: 'music', sizes: { any: ['2x1'], 2: long ? ['2x1'] : ['2x1', '1x1'] }, stain: 4, // a title needs the width
      read: () => title ? { title, by: str(S.artist, 60) } : null,
      draw(v, c) {
        const a = art('A cassette with its tape coming out'), words = el('div', 'stat', el('p', 'label', 'Most played'), el('p', 'names', v.title), v.by ? el('p', 'line', v.by) : null); words.dataset.fit = c.w > 1 ? 1 : .68;
        c.paint(p => {
          const b = now.boxOf(a), w = Math.min(b.w * .96, b.h / .86, 220), h = w * .62; if (w < 34) return; const x = b.x + b.w - w, y = b.y + Math.max(0, (b.h - h * 1.38) / (c.w > 1 ? 2 : 1)), g = p.ink(now.mark, 1), low = y + h * 1.2;
          g.lineWidth = Math.max(2, w * .024); g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(x + w * .68, y + h * .9); g.bezierCurveTo(x + w * .74, low + h * .2, x + w * .98, low + h * .12, x + w * .88, low - h * .06); g.bezierCurveTo(x + w * .78, low - h * .2, x + w * .6, low + h * .22, x + w * .48, low + h * .06); g.bezierCurveTo(x + w * .38, low - h * .1, x + w * .56, low - h * .14, x + w * .5, low + h * .02); g.bezierCurveTo(x + w * .42, low + h * .22, x + w * .2, low + h * .14, x + w * .04, low + h * .02); g.stroke(); cassette(p, x, y, w);
        });
        return [words, a];
      },
      css: beside('song') + '.w-song .names{font:500 1.35em/1.15 var(--serif);margin:5px 0 4px;text-wrap:balance;min-width:0}.w-song[data-size="2x1"] .stat{flex:0 1 56%;align-self:flex-start}.w-song.crowded .art{display:none}.w-song.crowded[data-size="2x1"] .stat{flex:1}.w-song[data-size="2x1"] .art{flex:1 1 0}',
      cases: { long: { title: 'An Invented Song That Goes On (Ten Minute Version) [Live]', by: 'The Longest Invented Orchestra' }, one: { title: 'Interminableness', by: 'Nobody Real' }, short: { title: 'Clay', by: null } },
    }];
  });

  /* ---------- Films: a cinema. A seat is taken for each film, and what's been on is up on the screen. ---------- */
  function seats(p, q, count) {
    let s = 30, cols, rows; do { s -= .5; cols = Math.floor(q.w / s); rows = Math.max(1, Math.floor(q.h / (s * 1.02))); } while (cols * rows < count && s > 4);
    const g = p.x, dx = q.w / cols, dy = q.h / rows, all = []; for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) all.push({ x: q.x + (k + .5) * dx, y: q.y + (r + 1) * dy, d: Math.hypot((k - (cols - 1) / 2) , (r - (rows - 1) / 2) * 1.9) + k * 1e-4 });
    all.sort((a, b) => a.d - b.d).forEach((z, i) => { const w = s * .78, h = s * .5, taken = i < count, shape = () => { g.beginPath(); g.roundRect(z.x - w / 2, z.y - h, w, h, [s * .2, s * .2, s * .06, s * .06]); g.fill(); }; erase(p); shape(); if (taken) { g.beginPath(); g.arc(z.x, z.y - h - s * .16, s * .21, 0, TAU); g.fill(); } else { p.ink(now.mark, .72); shape(); } });
  }
  now.widget({
    id: 'films', shows: 'films', sizes: ['1x1', '2x1'], stain: 5,
    read: c => num(c.totals.films?.total) ? { T: c.totals.films, seen: list(c.data.films?.recent).filter(f => str(f?.title, 200) && String(f.watchedOn || '').slice(0, 4) === c.year).map(f => ({ title: str(f.title, 90), stars: num(f.rating), url: now.safe(f.url, 'film') })) } : null,
    draw({ T, seen }, c) {
      const rows = c.size === '1x1' ? [] : fits(seen.map(f => f.title), 18, 4), screen = el('div', 'screen', stat('Films', n0(T.total))), room = el('div', 'room');
      if (rows.length) screen.append(el('ul', '', ...rows.slice(0, 4).map(t => el('li', '', now.linked(t, seen.find(f => f.title === t).url)))));
      room.setAttribute('role', 'img'); room.setAttribute('aria-label', `A cinema with ${n0(T.total)} ${T.total === 1 ? 'seat' : 'seats'} taken`);
      c.paint((p, q) => {
        const e = Math.min(14, q.h * .07), b = now.boxOf(screen); p.box(now.mark, q.x + e, q.y + e, q.w - 2 * e, q.h - 2 * e, 12, 1); p.bare(b.x, b.y, b.w, b.h, 8); // clear of the glass's rounded edge, which would smear it
        seats(p, now.boxOf(room), T.total);
      });
      return [screen, room];
    },
    css: `html .w-films{padding:12%;gap:6px}html .w-films[data-size="2x1"]{padding:6%}.w-films .screen{flex:none;padding:3px 7px;display:flex;justify-content:space-between;gap:14px;min-height:56%}.w-films .stat{flex:0 1 auto;max-width:100%}.w-films .room{flex:1;min-height:0}.w-films ul{padding-top:2px;line-height:1.2;display:flex;flex-direction:column;gap:3px}.w-films li{text-wrap:balance;overflow-wrap:anywhere;max-width:10em}`,
    cases: { lopsided: { T: { total: 1, since: null, until: null }, seen: [{ title: 'The Slow Ferry to an Invented Island', stars: 2.5 }] }, sixty: { T: { total: 60, since: null, until: null }, seen: [{ title: 'The Extraordinarily Long Title of an Invented Film, Part Two', stars: 5 }, { title: 'Salt Marsh', stars: 4 }, { title: 'Two Tickets to Nowhere', stars: null }, { title: 'A Kiln in Winter', stars: 3.5 }] }, most: { T: { total: 365, since: null, until: null }, seen: [] }, least: { T: { total: 1, since: null, until: null }, seen: [{ title: 'Salt Marsh', stars: 4.5 }] } },
  });
});
