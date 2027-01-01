/* Meetings, messages, emails, GitHub, words dictated and published, Claude Code, and tabs. How to write a widget is at the top of travel.js

   Each picture is made of the thing it counts:
     meetings    the coffee it took
     whatsapp    a heap of speech bubbles, each for a round number of messages
     emails      an envelope for what I sent, and beside it what came back: one for each time over
     code        GitHub's own grid of days
     dictated    a mouth, and the words coming out of it
     published   a page of newspaper. Each month's writing is an article, with an initial at its head
     claude      a prompt: an arrow for so many messages, and the cursor waiting for the next one
     tabs        the tab in front, and the rest in rows behind it */
(window.NOW ||= []).push(now => {
  const { el, num, list, n0, n1, stat, boxOf, LAND, SKY, SUN } = now, TAU = Math.PI * 2;
  const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const months = v => { const m = list(v).slice(0, 12).map(num); while (m.length < 12) m.push(null); return m; };
  const chance = i => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); }; // the same every time
  const art = say => { const e = el('div', 'art'); e.setAttribute('role', 'img'); e.setAttribute('aria-label', say); return e; };
  const byMonth = (m, unit) => m.map((v, i) => v === null ? '' : `${NAMES[i]} ${unit(v)}`).filter(Boolean).join(', ');
  const step = (n, most) => { for (let k = 1; k < 1e15; k *= 10) for (const s of [1, 2, 5]) if (n / (s * k) <= Math.max(1, most)) return s * k; return n || 1; }; // the smallest round number that divides n into few enough
  const redder = () => { const at = k => { const h = parseInt(String(now.inks[k]).slice(1), 16); return (h >> 16) - Math.max(h >> 8 & 255, h & 255); }; return at('sun') > at('sky') ? SUN : SKY; };
  /* Two cells wide: words on the left, the picture on the right. Otherwise the picture takes the room under the words */
  const css = id => `.w-${id} .art{flex:1;min-height:0;min-width:0}.w-${id}[data-size="2x1"]{flex-direction:row}.w-${id}[data-size="2x1"] .art{flex:0 1 54%;margin-left:auto}`;

  /* ---------- Meetings ---------- */
  now.widget({
    id: 'meetings', shows: 'meetings', sizes: { any: ['2x1', '1x1'], 2: ['1x1', '2x1'] }, stain: 4,
    read: c => !num(c.totals.meetings?.total) ? null : c.totals.meetings,
    draw(T, c) {
      const m = months(T.months), h = months(T.hoursByMonth), hours = num(T.hours);
      const a = art(`Meetings each month: ${byMonth(m, n0) || 'not known'}.${h.some(v => v !== null) ? ` Hours: ${byMonth(h, n1)}.` : ''}`);
      c.paint((p, q) => {
        /* The stack is as wobbly as it can be without falling over, and the last cup is still hot */
        const b = boxOf(a); if (b.h < 34) return; const i = now.mark, n = c.w > 1 ? 4 : 3, H = Math.min(b.h / (n * .8 + .22), b.w * .27), w = H * 1.42, x = b.x + b.w - w * 2.25, base = b.y + b.h;
        const cup = (x, y, turn, side, t) => { const g = p.ink(i, t); g.save(); g.translate(x, y); g.rotate(turn); g.beginPath(); g.moveTo(-w / 2, -H * .42); g.lineTo(w / 2, -H * .42); g.quadraticCurveTo(w / 2, H * .42, w * .24, H * .42); g.lineTo(-w * .24, H * .42); g.quadraticCurveTo(-w / 2, H * .42, -w / 2, -H * .42); g.fill(); g.lineWidth = H * .13; g.beginPath(); g.arc(side * w * .5, -H * .08, H * .22, 0, TAU); g.stroke(); g.restore(); };
        for (let k = 0; k < n; k++) cup(x + [0, .12, -.08, .16][k] * w, base - H * (.45 + k * .8), [0, .07, -.1, .13][k], k % 2 ? -1 : 1, k % 2 ? .5 : 1);
        const X = x + w * 1.45; cup(X, base - H * .45, 0, 1, 1); const g = p.ink(i, 1); g.lineWidth = Math.max(2, H * .1); g.lineCap = 'round'; for (const k of [-1, 0, 1]) { const s = X + k * w * .27, y = base - H * 1.12, h = H * (k ? .5 : .75); g.beginPath(); g.moveTo(s, y); g.bezierCurveTo(s + H * .22, y - h * .35, s - H * .22, y - h * .65, s, y - h); g.stroke(); }
      });
      return [stat('Meetings', n0(T.total), hours ? `${hours < 100 ? n1(hours) : n0(hours)} ${hours === 1 ? 'hour' : 'hours'}` : null), a];
    },
    css: css('meetings'),
  });

  /* A shape in ink on cleared paper, so things can lie on top of each other. draw(g) makes the path */
  const lay = (p, x, y, turn, halo, tone, path, marks) => {
    const g = p.x; g.save(); g.translate(x, y); g.rotate(turn); g.lineJoin = 'round'; g.globalCompositeOperation = 'source-over'; g.fillStyle = g.strokeStyle = '#000'; path(g); g.fill(); g.lineWidth = halo * 2; g.stroke();
    p.ink(now.mark, tone); path(g); g.fill(); g.globalCompositeOperation = 'source-over'; g.fillStyle = g.strokeStyle = '#000'; if (tone < .9) p.ink(now.mark, 1); marks?.(g); g.restore();
  };

  /* ---------- WhatsApps ---------- */
  now.widget({
    id: 'whatsapp', shows: 'whatsapp', sizes: ['1x1', '2x1'], stain: 1,
    read: c => !num(c.totals.whatsapp?.sent) ? null : c.totals.whatsapp,
    draw(T, c) {
      const a = art('A heap of speech bubbles');
      c.paint(p => {
        const b = boxOf(a); if (b.h < 26) return; const n = Math.max(1, Math.round(T.sent / step(T.sent, 6))), rows = []; for (let left = n, k = Math.ceil((Math.sqrt(8 * n + 1) - 1) / 2); left > 0; k = Math.max(1, k - 1)) { rows.push(Math.min(k, left)); left -= k; }
        const wide = 1 + (rows[0] - 1) * .84, w = Math.min(b.w / wide, b.h / (.76 + (rows.length - 1) * .46), 84), h = w * .6, halo = Math.max(1.8, w * .05), mid = b.x + b.w - w * wide / 2; let i = 0;
        const bubble = side => g => { const r = h * .42; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, r); g.moveTo(side * w * .12, h * .4); g.lineTo(side * w * .4, h * .78); g.lineTo(side * w * .38, h * .2); g.closePath(); };
        const inside = [g => { for (const k of [-1, 0, 1]) { g.beginPath(); g.arc(k * w * .2, 0, w * .062, 0, TAU); g.fill(); } }, g => { g.fillRect(-w * .3, -h * .2, w * .6, h * .13); g.fillRect(-w * .3, h * .07, w * .38, h * .13); }, g => { const s = h * .3; g.beginPath(); g.moveTo(0, s); g.bezierCurveTo(-s * 1.7, -s * .1, -s * .8, -s * 1.3, 0, -s * .4); g.bezierCurveTo(s * .8, -s * 1.3, s * 1.7, -s * .1, 0, s); g.fill(); }];
        rows.forEach((k, j) => { for (let m = 0; m < k; m++, i++) lay(p, mid + (m - (k - 1) / 2) * w * .84, b.y + b.h - h * .72 - j * w * .46, (chance(i + 40) - .5) * .22, halo, (m + j) % 2 ? .4 : 1, bubble(m < k / 2 ? -1 : 1), inside[(m + j * 2) % 3]); });
      });
      return [stat('WhatsApps sent', n0(T.sent)), a];
    },
    css: css('whatsapp'),
    cases: { one: { sent: 1 }, few: { sent: 14 }, most: { sent: 98500 } },
  });

  /* ---------- Emails ---------- */
  now.widget({
    id: 'emails', shows: 'emails', sizes: { any: ['2x1', '1x1'], 2: ['1x1', '2x1'] }, stain: 2,
    read: c => !num(c.totals.emails?.sent) ? null : c.totals.emails,
    draw(T, c) {
      const got = num(T.received), a = art(got ? 'One envelope, beside a pile of them falling over' : 'An envelope');
      c.paint((p, q) => {
        const b = boxOf(a); if (b.h < 24) return; const n = got ? Math.max(1, Math.min(9, Math.round(got / T.sent))) : 0, loose = n > 7 ? 2 : 0, pile = n - loose, w = Math.min(b.w * (n ? .3 : .6), b.h / (n > 1 ? 1.05 : .68), 78), h = w * .64, up = pile > 1 ? Math.min(h * .62, (b.h - h * 1.25) / (pile - 1)) : 0, floor = b.y + b.h - h / 2, halo = Math.max(1.5, w * .045);
        const letter = (x, y, turn, tone) => lay(p, x, y, turn, halo, tone, g => { g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, w * .07); }, g => { g.lineWidth = Math.max(1.6, w * .055); g.lineCap = 'round'; g.beginPath(); g.moveTo(-w * .43, -h * .38); g.lineTo(0, h * .12); g.lineTo(w * .43, -h * .38); g.stroke(); });
        if (!n) return letter(b.x + b.w - w / 2 - 2, floor, 0, 1);
        /* The higher it gets the further it leans, and the last few are already on their way down */
        const X = b.x + b.w - w * (loose ? 1.5 : pile > 3 ? .85 : .55); letter(b.x + w / 2 + 1, floor, 0, 1);
        for (let k = 0; k < pile; k++) { const t = k / 6; letter(X + (chance(k + 3) - .5) * w * .14 + t * t * w * .3, floor - k * up, (chance(k + 21) - .5) * .12 + t * t * .3, k % 2 ? .4 : 1); }
        if (loose) { letter(X + w * .98, floor - (b.h - h) * .5, 1.05, .4); letter(X + w * .94, floor - h * .04, -.16, 1); }
      });
      return [stat('Emails sent', n0(T.sent), got ? `${n0(got)} received` : null), a];
    },
    css: css('emails') + '.w-emails[data-size="2x1"] .art{flex-basis:62%}',
    cases: { one: { sent: 1 }, even: { sent: 40, received: 38 }, few: { sent: 12, received: 61 }, most: { sent: 5210, received: 91400 } },
  });

  /* ---------- GitHub: a corner of its own picture, in five strengths. A drawing, not a chart: the squares don't stand for days, but there are never more filled than there were contributions ---------- */
  const GREENS = [2, 0, 4, 1, 3, 0, 4, 0, 3, 1, 0, 2, 4, 1, 1, 4, 0, 3, 2, 0, 3, 3, 0, 2, 4, 0, 1, 2, 0, 2, 1, 0, 3, 4, 2];
  now.widget({
    id: 'code', shows: 'code', sizes: ['1x1'], stain: 1,
    read: c => !num(c.totals.code?.total) ? null : c.totals.code,
    draw(T, c) {
      const m = months(T.months), a = art(`Contributions each month: ${byMonth(m, n0) || 'not known'}`);
      c.paint(p => {
        const b = boxOf(a), rows = Math.max(2, Math.min(5, Math.floor(b.h / (b.w / 7) + .03))), pitch = Math.min(b.w / (7 - .16), b.h / (rows - .16)), s = pitch * .84, cols = Math.floor(b.w / pitch + .16); let left = T.total;
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const k = left > 0 ? GREENS[(j * 7 + i) % 35] : 0; if (k) left--; const x = b.x + i * pitch, y = b.y + b.h - rows * pitch + (pitch - s) + j * pitch; p.bare(x, y, s, s, s * .26); p.box(now.mark, x, y, s, s, s * .26, [.16, .36, .56, .76, 1][k]); }
      });
      return [stat('GitHub commits', n0(T.total)), a];
    },
    css: `.w-code .art{flex:1;min-height:0;min-width:0}`,
  });

  /* ---------- Words dictated ---------- */
  now.widget({
    id: 'dictated', shows: 'dictated', sizes: ['1x1', '2x1'], stain: 0, keep: true, // pink, or the lips aren't
   
    read: c => !num(c.totals.dictated?.total) ? null : c.totals.dictated,
    draw(T, c) {
      const a = art('A mouth, talking'), f = stat('Words dictated', n0(T.total));
      c.paint((p, q) => {
        const b = boxOf(a), w = c.w > 1 ? q.h * .56 : q.w * (c.h > 1 ? .62 : .44), h = w * .66, x = c.w > 1 ? q.x + q.w - 20 - w * .72 : c.h > 1 ? q.x + q.w / 2 : q.x + q.w - 18 - w / 2, y = c.w > 1 ? q.y + q.h * .5 : c.h > 1 ? b.y + b.h * .52 : q.y + q.h - 16 - h / 2;
        const keep = [...f.querySelectorAll('.label,.big')].map(e => { const r = document.createRange(); r.selectNodeContents(e); return boxOf(r); });
        const lip = redder(), slots = [], gap = c.phone || c.size === '1x1' ? 8 : 10; let seed = 0;
        /* Rings of words round the mouth, wherever there's room. Each dash stands for a round number of them */
        for (let k = 0; k < 60; k++) {
          const rx = w * .5 + gap * (1.1 + k), ry = h * .5 + gap * (1.1 + k); if (rx > q.w * 1.2) break;
          for (let t = chance(k) * .3, end = t + TAU; t < end;) {
            const long = 6 + 13 * chance(++seed), r = Math.hypot(rx * Math.sin(t), ry * Math.cos(t)), d = long / r, u = x + rx * Math.cos(t + d / 2), v = y + ry * Math.sin(t + d / 2), e = long / 2 + 6; if (t + d > end - 5 / r) break;
            if (u > q.x + 19 + long / 2 * Math.abs(Math.sin(t)) && u < q.x + q.w - 22 && v > q.y + 20 && v < q.y + q.h - 20 && !keep.some(z => u > z.x - e && u < z.x + z.w + e && v > z.y - 9 && v < z.y + z.h + 9)) slots.push([rx, ry, t, t + d]); t += d + 6.5 / r;
          }
        }
        const n = Math.round(T.total / step(T.total, slots.length)), g = p.ink(now.mark, 1); g.lineWidth = gap * .42; g.lineCap = 'round';
        for (const [rx, ry, s, e] of slots.slice(0, n)) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, s, e); g.stroke(); }
        const X = v => x + v * w / 2, Y = v => y + v * h / 2, z = p.x, path = pts => { z.beginPath(); z.moveTo(X(pts[0]), Y(pts[1])); for (let k = 2; k < pts.length; k += 6) z.bezierCurveTo(X(pts[k]), Y(pts[k + 1]), X(pts[k + 2]), Y(pts[k + 3]), X(pts[k + 4]), Y(pts[k + 5])); };
        p.ink(lip, 1); path([-1, -.08, -.72, -.5, -.42, -1, -.2, -.98, -.1, -.98, -.05, -.84, 0, -.84, .05, -.84, .1, -.98, .2, -.98, .42, -1, .72, -.5, 1, -.08, .7, .62, .4, 1, 0, 1, -.4, 1, -.7, .62, -1, -.08]); z.fill();
        p.ink(LAND, 1); path([-.74, -.06, -.45, -.5, -.2, -.56, 0, -.46, .2, -.56, .45, -.5, .74, -.06, .5, .5, .25, .62, 0, .62, -.25, .62, -.5, .5, -.74, -.06]); z.fill(); z.save(); z.clip();
        p.bare(X(-.5), Y(-.9), w * .5, h * .36, h * .07);
        const tongue = () => { z.beginPath(); z.ellipse(X(0), Y(.72), w * .24, h * .23, 0, 0, 7); z.fill(); }; z.globalCompositeOperation = 'source-over'; z.fillStyle = '#000'; tongue(); p.ink(lip, 1); tongue(); z.restore();
      });
      return [f, a];
    },
    css: css('dictated'),
  });

  /* ---------- Words published ---------- */
  now.widget({
    id: 'published', shows: 'writing', sizes: ['1x1', '2x1'], stain: 5,
    read: c => !num(c.totals.writing?.total) ? null : c.totals.writing,
    draw(T, c) {
      const m = months(T.months), posts = num(T.posts), a = art(`Words published each month: ${byMonth(m, n0) || 'not known'}`);
      c.paint(p => {
        const b = boxOf(a), cols = b.w > 250 ? 4 : 3, gutter = 10, w = (b.w - gutter * (cols - 1)) / cols, pitch = 8, thick = 4.6, rows = Math.floor((b.h + pitch - thick) / pitch), top = b.y + b.h - rows * pitch + pitch - thick, s = 2 * pitch + thick; if (rows < 1) return;
        const known = m.filter(Boolean), parts = known.length ? known : T.total ? [T.total] : [], sum = parts.reduce((x, y) => x + y, 0), g = p.ink(now.mark, 1);
        /* Set the articles one after another down the columns, at so many words to a line */
        const set = each => { let at = 0; const out = parts.map(v => { const n = Math.max(1, Math.round(v / each)); if (at % rows > rows - Math.min(n, 3)) at = Math.ceil(at / rows) * rows; const from = at; at += n; const end = at; if (at % rows) at++; return { from, n, end }; }); return { out, end: out.at(-1)?.end || 0 }; };
        let each = Math.max(8, sum / (cols * rows)), all = set(each); for (let k = 0; k < 80 && all.end > cols * rows; k++) all = set(each *= 1.03);
        const put = (k, from, to, tall = thick) => { const col = Math.floor(k / rows); if (col < cols) g.fillRect(b.x + col * (w + gutter) + from * w, top + k % rows * pitch, w * (to - from), tall); };
        all.out.forEach(({ from, n }, j) => { const cap = n > 3; if (cap) put(from, 0, s / w, s); for (let k = 0; k < n; k++) put(from + k, cap && k < 3 ? (s + 5) / w : 0, k === n - 1 ? .35 + .4 * chance(j + 5) : 1); });
      });
      return [stat('Words published', n0(T.total), posts && c.w > 1 ? `${n0(posts)} ${posts === 1 ? 'post' : 'posts'}` : null), a];
    },
    css: css('published'),
  });

  /* ---------- Claude Code ---------- */
  now.widget({
    id: 'claude', shows: 'claude', sizes: ['1x1', '2x1'], stain: 3,
    read: c => !num(c.totals.claude?.total) ? null : c.totals.claude,
    draw(T, c) {
      const a = art('A prompt, waiting for the next message');
      c.paint(p => {
        const b = boxOf(a), h = c.w > 1 ? b.h : Math.min(b.h, 90), y = b.y + b.h - h, tip = h * .3, cur = h * .2, n = Math.round(T.total / step(T.total, 10)), pitch = Math.min(h * .24, (b.w - cur - tip) / Math.max(1, n)), t = pitch * .6, g = p.ink(now.mark, 1), end = b.x + b.w - cur;
        for (let k = 0; k < n; k++) { const x = end - tip - (n - k) * pitch; g.beginPath(); g.moveTo(x, y); g.lineTo(x + t, y); g.lineTo(x + t + tip, y + h / 2); g.lineTo(x + t, y + h); g.lineTo(x, y + h); g.lineTo(x + tip, y + h / 2); g.fill(); }
        g.fillRect(end, y, cur, h);
      });
      return [stat(c.w > 1 ? 'Messages to Claude' : 'Claude messages', n0(T.total)), a];
    },
    css: css('claude'),
  });

  /* ---------- Tabs. Only ever a number right now, whichever year is picked ---------- */
  now.widget({
    id: 'tabs', shows: 'tabs', sizes: ['1x1', '2x1'], stain: 2,
    read: c => !c.live || !num(c.data.tabs?.open) ? null : c.data.tabs,
    draw(T, c) {
      const n = Math.max(0, Math.round(T.open)), a = art(`${n0(n)} browser ${n === 1 ? 'tab' : 'tabs'}`);
      c.paint(p => {
        if (!n) return; const b = boxOf(a), g = p.ink(now.mark, 1), foot = b.y + b.h;
        const tab = (x, low, w, h) => { const t = Math.min(h * .34, w * .2), f = w > 50 ? 5 : .5; g.beginPath(); g.moveTo(x, low); g.quadraticCurveTo(x + f, low, x + f, low - f); g.lineTo(x + f, low - h + t); g.quadraticCurveTo(x + f, low - h, x + f + t, low - h); g.lineTo(x + w - f - t, low - h); g.quadraticCurveTo(x + w - f, low - h, x + w - f, low - h + t); g.lineTo(x + w - f, low - f); g.quadraticCurveTo(x + w - f, low, x + w, low); g.fill(); };
        /* The one in front, on its window, with its cross and the plus for another */
        const F = Math.min(b.w / 4.8, Math.max(22, Math.min(34, b.h * (n > 1 ? .26 : .5)))), bar = F * .34, W = F * 3.2, low = foot - bar, thick = Math.max(3.6, F * .12);
        g.fillRect(b.x, low - .5, b.w, bar + .5); tab(b.x + F * .3, low, W, F);
        const lines = (x, y, r, turn) => { g.lineWidth = thick; g.lineCap = 'round'; for (const k of [0, Math.PI / 2]) { const u = Math.cos(turn + k) * r, v = Math.sin(turn + k) * r; g.beginPath(); g.moveTo(x - u, y - v); g.lineTo(x + u, y + v); g.stroke(); } };
        lines(b.x + F * .3 + W + F * .6, low - F * .5, F * .26, 0); g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#000'; lines(b.x + F * .3 + W - F * .6, low - F * .5, F * .2, Math.PI / 4);
        /* The rest in rows behind it. They shrink as there get to be more, as they do in a browser, but never too small to make out: past that, each stands for a round number */
        const gap = 6, small = 28, base = low - F - gap - 1, room = base - b.y - 6; if (n < 2 || room < 13) return; p.ink(now.mark, 1);
        const fits = (w, h) => Math.floor((b.w + gap) / (w + gap)) * Math.floor((room + gap) / (h + gap)), all = Math.max(1, Math.round((n - 1) / step(n - 1, fits(small, 13)))); let w = Math.min(64, b.w); while (w > small && fits(w, Math.max(13, w * .42)) < all) w -= .5;
        const cols = Math.floor((b.w + gap) / (w + gap)), h = Math.max(13, w * .42); w = (b.w + gap) / cols - gap;
        for (let k = 0; k < all; k++) tab(b.x + k % cols * (w + gap), base - Math.floor(k / cols) * (h + gap), w, h);
      });
      return [stat('Tabs open', n0(n)), a];
    },
    css: css('tabs'),
    cases: { one: { open: 1, updatedAt: now.today() }, some: { open: 90, updatedAt: now.today() }, most: { open: 640, updatedAt: now.today() } },
  });
});
