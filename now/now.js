/* The Now page.
   One sheet of paper on a grid where a single square is a day. The big cubes sit on that grid and the year runs
   round them, left to right and top to bottom, like text round a picture.
   Four ink plates are drawn flat, then one shader prints them on paper: once on load, and once more when you change something.
   Name, colours, units and which cubes to show all come from config.json. */
(() => {
'use strict';
const HOME = new URL('.', document.currentScript.src).href;
const $ = s => document.querySelector(s);
const sheet = $('#sheet'), canvas = $('#print'), daysEl = $('#days'), blocksEl = $('#blocks'), label = $('#label');
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const sample = new URLSearchParams(location.search).get('sample'); // ?sample, or ?sample=flying
const SOURCE = HOME + (sample === null ? 'data.json' : sample === 'flying' ? 'data/sample-flying.json' : 'data/sample.json');

const config = {
  name: '', title: '', description: '', homeUrl: '/',
  palette: { ink: '#2f3231', dusk: '#78566f', clay: '#bb796a', duckEgg: '#9fb8b6', paper: '#e8e1e7' },
  units: { distance: 'km', temperature: 'C' },
  cubes: ['flight', 'location', 'weather', 'upTo', 'steps', 'countries', 'days', 'flights', 'music', 'films', 'meetings'],
};

/* ---------- Words and numbers. Everything in the data is untrusted: it only ever becomes text ---------- */
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; for (const k of kids) if (k != null && k !== '') e.append(k); return e; };
const str = (v, max = 160) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const num = v => typeof v === 'number' && isFinite(v) ? v : null;
const list = v => Array.isArray(v) ? v.filter(Boolean) : [];
const n0 = v => Math.round(v).toLocaleString('en-GB');
const n1 = v => (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('en-GB');
const many = (n, one, more = one + 's') => `${n1(n)} ${n === 1 ? one : more}`;
const the = c => /^(United |Netherlands|Philippines|Bahamas|Maldives|Seychelles|Gambia|Czech Rep|Dominican Rep|Cayman|Faroe)/.test(c) ? 'the ' + c : c;
const and = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0] || '';
const isDay = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d/.test(s) && !isNaN(Date.parse(s.slice(0, 10)));
const isTime = s => isDay(s) && s.length > 10 && !isNaN(Date.parse(s));
const DAY = 864e5;
const at = s => Date.parse(s.slice(0, 10) + 'T00:00:00Z');
const iso = t => new Date(t).toISOString().slice(0, 10);
const inUTC = (s, o) => new Date(at(s)).toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });
const niceDay = s => inUTC(s, { day: 'numeric', month: 'long', ...(Math.abs(at(today()) - at(s)) < 60 * DAY || s.slice(0, 4) === today().slice(0, 4) ? {} : { year: 'numeric' }) });
const zoneOK = z => { try { new Intl.DateTimeFormat('en-GB', { timeZone: z }); return !!z; } catch { return false; } };
let data = {}, zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const nowMs = () => data.sample && isTime(data.updatedAt) ? Date.parse(data.updatedAt) : Date.now(); // sample data keeps its own date
const dayIn = (ms, z) => new Intl.DateTimeFormat('en-CA', { timeZone: z, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
const dayOf = s => isTime(s) ? dayIn(Date.parse(s), zone) : isDay(s) ? s.slice(0, 10) : null;
const today = () => dayIn(nowMs(), zone);
const old = s => !!s && at(today()) - at(s) > 2 * DAY;
const clock = () => new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(nowMs());
const span = min => { const h = Math.floor(min / 60), m = Math.round(min % 60); return [h ? `${h} h` : '', m || !h ? `${m} min` : ''].filter(Boolean).join(' '); };
const deg = c => Math.round(config.units.temperature === 'F' ? c * 9 / 5 + 32 : c);
const dist = km => /^mi/.test(config.units.distance) ? `${n0(km * .621371)} miles` : `${n0(km)} km`;
const HOSTS = {
  music: /^(music|itunes)\.apple\.com$|^open\.spotify\.com$|^(www\.)?last\.fm$/,
  film: /^(www\.)?letterboxd\.com$|^boxd\.it$|^(www\.)?(themoviedb\.org|imdb\.com)$/,
  art: /^([\w-]+\.)+mzstatic\.com$|^i\.scdn\.co$|^lastfm\.freetls\.fastly\.net$/,
  poster: /^a\.ltrbxd\.com$|^image\.tmdb\.org$|^([\w-]+\.)+mzstatic\.com$/,
};
const safe = (u, kind) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.port && HOSTS[kind].test(x.hostname) ? x.href : null; } catch { return null; } };
const linked = (text, href) => { if (!href) return text; const a = el('a', '', text); a.href = href; a.rel = 'noopener noreferrer'; return a; };
const picture = src => { // printed as a halftone, ink on clay: see .photo in now.css
  const wrap = el('div', 'photo'); const im = el('img'); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.decoding = 'async'; im.onerror = () => { wrap.remove(); print(); }; im.src = src; wrap.append(el('div', 'screen', im)); return wrap; };
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[øØ]/g, 'o').replace(/[łŁ]/g, 'l').replace(/[æÆ]/g, 'ae').replace(/[đĐð]/g, 'd').replace(/ı/g, 'i');

/* The month and the year to date, or only the month while the two are the same: all of January, and any year that's just begun */
const toDate = (ref, month, year, get) => [[`in ${inUTC(ref, { month: 'long' })}`, month], [`in ${ref.slice(0, 4)}`, year]].filter(([, v]) => get(v) !== null).filter(([, v], i, a) => !i || (ref.slice(5, 7) !== '01' && a.some(([, m]) => m !== v && get(m) !== get(v))));

/* ---------- Colour ---------- */
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const light = h => rgb(h).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
let paperOnDusk = true;
function colours() {
  const c = config.palette, on = bg => contrast(c.ink, bg) > contrast(c.paper, bg) ? c.ink : c.paper; paperOnDusk = on(c.dusk) === c.paper;
  for (const [k, v] of [['ink', c.ink], ['dusk', c.dusk], ['clay', c.clay], ['egg', c.duckEgg], ['paper', c.paper], ['on-dusk', on(c.dusk)], ['on-egg', on(c.duckEgg)]]) root.style.setProperty('--' + k, v);
  $('meta[name=theme-color]').content = c.paper;
}

/* ---------- Ink ---------- */
const INK = 0, DUSK = 1, CLAY = 2, EGG = 3;
const DOT = 0, GRAIN = 128, LINE = 255; // how a tint is screened
const FRAG = `precision highp float;
uniform vec2 size; uniform float dpr, front; uniform vec3 paper, i0, i1, i2, i3; uniform sampler2D P0, P1, P2, P3, Q0, Q1, Q2, Q3;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
vec2 turn(vec2 p, float a){ return vec2(p.x*cos(a) - p.y*sin(a), p.x*sin(a) + p.y*cos(a)); }
vec2 onPlate(vec2 p, vec2 off, float seed){ return (p + off + (vec2(noise(p*.35 + seed), noise(p*.35 + seed + 40.)) - .5) * .9) / size; }
float ink(vec4 s, vec2 p, float ang, float seed){
  float t = s.a; if (t < .01) return 0.;
  float g = noise(p*.95 + seed*3.);
  vec2 h = turn(p, ang) * (6.2832 / 5.2);
  float dots = 1. - (.5 + .25*(cos(h.x) + cos(h.y)) + (g-.5)*.16);
  float grain = clamp((g-.5)*1.25 + .5, 0., 1.)*.75 + noise(p*.42 + seed)*.25;
  float line = .5 + .46*cos(turn(p, ang).y * 6.2832 / 7.) + (g-.5)*.2;
  float edge = clamp(s.r < .25 ? dots : s.r < .75 ? grain : line, .04, .96);
  float firm = smoothstep(.0, .5, s.g - noise(p*.09 + seed)*.34); // ragged, so the edge of it never shows
  float c = t > .975 ? 1. : smoothstep(edge - .09, edge + .09, t);
  float uneven = noise(p*.012 + seed*2.)*.6 + noise(p*.05 + seed)*.4;
  float tooth = noise(p*.62 + seed*7. + 100.)*.75 + noise(p*1.5 + seed)*.25;
  c *= 1. - smoothstep(.80 - .07*uneven, .88 - .05*uneven, tooth) * (1. - firm*.9);   // where the paper didn't take the ink; under words it nearly always does
  return c * mix(.88 + .2*uneven + .2*(g-.5), .99 + .06*uneven + .14*(g-.5), firm);
}
vec3 over(vec3 c, vec3 k, float d){ return min(c * pow(max(k, .004) / max(paper, .004), vec3(d)), 1.); } // inks are see-through, so two make a third
void main(){
  vec2 p = vec2(gl_FragCoord.x, size.y*dpr - gl_FragCoord.y) / dpr;
  float fibre = noise(vec2(p.x*.09, p.y*.9))*.5 + noise(vec2(p.x*.8, p.y*.13) + 50.)*.5;
  vec3 c = paper * (1. + (noise(p*1.1)-.5)*.055 + (fibre-.5)*.05);
  c *= 1. - smoothstep(.93, .97, noise(p*vec2(.5,.33) + 300.)) * step(.6, noise(p*.05 + 9.)) * .16;
  // a new print climbs up the sheet as stipple
  float speck = noise(p*.9)*.8 + noise(p*.3 + 5.)*.2;
  bool next = front >= 1. || clamp(.5 + (p.y/size.y - mix(1.3, -.3, front)) / .5, 0., 1.) * .98 + .01 > speck;
  vec2 a = onPlate(p, vec2(1.3, -.9), 11.), b = onPlate(p, vec2(-1.2, 1.1), 23.), d = onPlate(p, vec2(.9, 1.4), 37.), e = onPlate(p, vec2(0.), 51.);
  vec4 s3 = next ? texture2D(Q3, a) : texture2D(P3, a), s2 = next ? texture2D(Q2, b) : texture2D(P2, b), s1 = next ? texture2D(Q1, d) : texture2D(P1, d), s0 = next ? texture2D(Q0, e) : texture2D(P0, e);
  c = over(c, i3, ink(s3, p, .262, 11.)); c = over(c, i2, ink(s2, p, 1.309, 23.)); c = over(c, i1, ink(s1, p, .785, 37.)); c = over(c, i0, ink(s0, p, 0., 51.));
  gl_FragColor = vec4(c, 1.);
}`;

const bigType = size => `700 ${size}px Cube, "Cube stand-in", monospace`;
class Plates {
  constructor(w, h, k) { this.x = [0, 1, 2, 3].map(() => { const c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); const x = c.getContext('2d'); x.scale(c.width / w, c.height / h); return x; }); }
  pen(ink, tint, screen = DOT) { const x = this.x[ink]; x.globalCompositeOperation = tint ? 'source-over' : 'destination-out'; x.fillStyle = x.strokeStyle = tint ? `rgba(${screen},0,0,${tint})` : '#000'; return x; }
  box(ink, x, y, w, h, r, tint = 1, screen) { const c = this.pen(ink, tint, screen); c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); c.fill(); }
  cut(ink, x, y, w, h, r) { this.box(ink, x, y, w, h, r, 0); }
  bare(x, y, w, h, r) { for (const i of [INK, DUSK, CLAY, EGG]) this.cut(i, x, y, w, h, r); }
  type(ink, s, x, y, size, tint = 1, align = 'left') { const c = this.pen(ink, tint); c.font = bigType(size); c.textAlign = align; c.fillText(s, x, y); }
  /* Firmer pressure behind words, fading out round the edge: only the green channel changes, and the shader reads it */
  smooth(ink, x, y, w, h) { const c = this.x[ink]; c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(0,255,0,.24)'; for (let i = 0; i < 9; i++) { const o = i * 3.4 - 3; c.beginPath(); c.roundRect(x - o, y - o, w + 2 * o, h + 2 * o, 14 + o); c.fill(); } }
  line(ink, d, x, y, s, w, tint = 1) { const c = this.pen(ink, tint); c.save(); c.translate(x, y); c.scale(s, s); c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.stroke(new Path2D(d)); c.restore(); }
}

const press = {
  gl: null, run: 0, k: 2,
  start() {
    if (this.gl) return true;
    const gl = this.gl = canvas.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) return false;
    const pr = gl.createProgram(), mk = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s); };
    mk(gl.VERTEX_SHADER, 'attribute vec2 v; void main(){ gl_Position = vec4(v, 0., 1.); }'); mk(gl.FRAGMENT_SHADER, FRAG);
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.error(gl.getProgramInfoLog(pr)); this.gl = null; return false; }
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const v = gl.getAttribLocation(pr, 'v'); gl.enableVertexAttribArray(v); gl.vertexAttribPointer(v, 2, gl.FLOAT, false, 0, 0);
    this.u = n => gl.getUniformLocation(pr, n);
    'P0 P1 P2 P3 Q0 Q1 Q2 Q3'.split(' ').forEach((n, i) => gl.uniform1i(this.u(n), i));
    const c = config.palette; [['paper', c.paper], ['i0', c.ink], ['i1', c.dusk], ['i2', c.clay], ['i3', c.duckEgg]].forEach(([n, h]) => gl.uniform3fv(this.u(n), rgb(h)));
    return true;
  },
  load(plates, unit) { const gl = this.gl;
    return plates.x.map((x, i) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit + i); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, x.canvas); x.canvas.width = 0;
      for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
      return t; }); },
  /* from: draws what's on the paper now, for a print that climbs over it. Leave it out for a straight print. */
  print(W, H, draw, from) {
    const run = ++this.run; cancelAnimationFrame(this.raf); this.drop?.();
    const make = f => { const p = new Plates(W, H, this.k); f(p); return p; };
    if (!this.start()) return this.flat(W, H, draw, make);
    const gl = this.gl, max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), 8192);
    const dpr = Math.min(devicePixelRatio || 1, 2, max / H, max / W, Math.sqrt(14e6 / (W * H)));
    this.k = Math.min(Math.max(dpr, 1.5), max / H, max / W);
    const w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    canvas.style.cssText = `width:${W}px;height:${H}px`;
    gl.viewport(0, 0, w, h); gl.uniform2f(this.u('size'), W, H); gl.uniform1f(this.u('dpr'), dpr);
    const go = from && !calm.matches;
    const tex = [...this.load(make(draw), 4), ...(go ? this.load(make(from), 0) : [])];
    this.drop = () => { tex.forEach(t => gl.deleteTexture(t)); this.drop = null; };
    const frame = f => { gl.uniform1f(this.u('front'), f); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    if (!go) { frame(1); this.drop(); return; }
    let t0 = 0; frame(0);
    const step = t => { if (run !== this.run || !this.drop) return; t0 ||= t; const f = Math.min(1, (t - t0) / 900); frame(f * f * (3 - 2 * f)); if (f < 1) this.raf = requestAnimationFrame(step); else this.drop(); };
    this.raf = requestAnimationFrame(step);
    // a tab in the background gets no frames, so finish the print anyway
    setTimeout(() => { if (run === this.run && this.drop) { cancelAnimationFrame(this.raf); frame(1); this.drop(); } }, 1600);
  },
  /* No WebGL: the same plates, laid on flat */
  flat(W, H, draw, make) {
    const x = canvas.getContext('2d'); if (!x) { root.classList.add('flat'); return; }
    const k = this.k = Math.min(2, 8192 / H), p = make(draw), c = config.palette, base = rgb(c.paper); canvas.width = W * k; canvas.height = H * k; canvas.style.cssText = `width:${W}px;height:${H}px`;
    x.fillStyle = c.paper; x.fillRect(0, 0, canvas.width, canvas.height); x.globalCompositeOperation = 'multiply';
    [c.ink, c.dusk, c.clay, c.duckEgg].forEach((h, i) => { const q = p.x[i], t = rgb(h).map((v, j) => Math.round(Math.min(1, v / Math.max(base[j], .004)) * 255)); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = `rgb(${t})`; q.fillRect(0, 0, canvas.width, canvas.height); x.drawImage(q.canvas, 0, 0, canvas.width, canvas.height); });
    x.globalCompositeOperation = 'source-over';
  },
};
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(press.raf); press.gl = null; press.drop = null; });
canvas.addEventListener('webglcontextrestored', () => print());

/* Every country gets its own print: inks alone, inks over each other, and tints. After ten they start again with a hole in the middle. */
const FACES = [[[EGG, 1]], [[DUSK, 1]], [[CLAY, 1]], [[EGG, 1], [CLAY, 1]], [[DUSK, .45, DOT]], [[CLAY, .5, LINE]], [[EGG, 1], [DUSK, 1]], [[INK, .42, GRAIN]], [[CLAY, .5, DOT], [EGG, 1]], [[INK, .5, LINE]]];
let faceOf = new Map();
function face(p, code, x, y, s) {
  const i = faceOf.get(code) ?? 0, r = s * .27;
  for (const [ink, t, scr] of FACES[i % 10]) p.box(ink, x, y, s, s, r, t, scr);
  if (i % 20 > 9) p.bare(x + s * .3, y + s * .3, s * .4, s * .4, s * .12);
}

/* ---------- Blocks: each returns { id, el, w: cells wide [wide, middle, phone], paint } or null ---------- */
let landmarks = null, year = null, only = null;
const box = e => { const a = e.getBoundingClientRect(), b = sheet.getBoundingClientRect(); return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height }; };
const textBox = t => { const r = document.createRange(); r.selectNodeContents(t); const a = r.getBoundingClientRect(), b = sheet.getBoundingClientRect(); return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height, mid: a.top - b.top + a.height / 2 }; };
/* Prints an element's big type exactly where the browser laid it out */
function setInk(p, ink, e, tint = 1) { const size = parseFloat(getComputedStyle(e).fontSize), t = e.firstChild, a = textBox(t); p.type(ink, t.textContent, a.x, a.mid + size * .25, size, tint); return { ...a, size }; }

/* The flight that's in the air right now, or null once it has landed */
function flying() {
  const F = data.flights?.current; if (!F || !config.cubes.includes('flight') || !isTime(F.departedAt) || !isTime(F.arrivesAt)) return null;
  const a = Date.parse(F.departedAt), b = Date.parse(F.arrivesAt), t = nowMs(); if (!(a < b) || t < a || t >= b) return null;
  return { F, done: (t - a) / (b - a), gone: (t - a) / 6e4, left: (b - t) / 6e4 };
}
const code = v => /^[A-Z]{3}$/.test(v) ? v : null;
const hiya = rest => config.name ? `Hiya, I'm ${config.name}${rest ? ', and ' + rest : ''}.` : rest ? rest[0].toUpperCase() + rest.slice(1) + '.' : 'Hiya.';

const MAKE = {
  /* The name of the place, a cube to a letter */
  tiles(d) {
    const up = flying(), A = up && code(up.F.from), B = up && code(up.F.to), route = A && B;
    const city = !up && config.cubes.includes('location') && str(d.location?.city, 60);
    const word = route ? `${A} ${B}` : plain(city || (up ? 'Flying' : 'Now')).toUpperCase().replace(/[^A-Z0-9 '-]/g, '').trim() || 'NOW';
    const e = el('div', 'block tiles'); e.setAttribute('aria-hidden', 'true');
    return { id: 'tiles', el: e, bare: true,
      /* The biggest cubes that fit the width without breaking a word, unless one is just too long */
      fit(w, tall, most) {
        const words = word.split(/ +/), longest = Math.max(...words.map(t => t.length)); let best = null;
        for (let n = 2; n <= 24; n++) {
          const rows = []; for (const t of words) { if (rows.length && rows.at(-1).length + 1 + t.length <= n) rows.push(rows.pop() + ' ' + t); else rows.push(t); }
          const cut = rows.flatMap(r => { if (r.length <= n) return [r]; const k = Math.ceil(r.length / n), z = Math.ceil(r.length / k); return Array.from({ length: k }, (_, i) => r.slice(i * z, i * z + z)); }).filter(Boolean);
          const long = Math.max(...cut.map(r => r.length)), s = Math.min(most, w / long, tall / cut.length), score = s * (longest > n ? .42 : 1) * (1 - .04 * cut.length);
          if (!best || score > best.score + .001) best = { score, s, rows: cut, long };
        }
        this.s = best.s; this.rows = best.rows; this.w = Math.ceil(best.long * best.s - .01); this.h = Math.ceil(best.rows.length * best.s - .01);
      },
      paint(p, u, b) {
        const s = this.s * u, lap = s * .085, g = u * .055, x0 = b.x - g, y0 = b.y - g;
        this.rows.forEach((row, r) => [...row].forEach((ch, i) => {
          const x = x0 + i * s, y = y0 + r * s;
          if (ch === ' ') { if (route) { p.box(DUSK, x - lap, y + g, s + 2 * lap, s - 2 * g, s * .23); p.line(paperOnDusk ? DUSK : INK, 'M-9 -13L6 0L-9 13', x + s / 2, y + s / 2, s / 62, 8.6, paperOnDusk ? 0 : 1); } return; }
          const joined = j => row[j] && (route || row[j] !== ' '), l = joined(i - 1) ? -lap : g, q = joined(i + 1) ? -lap : g, size = s * 1.02;
          p.box((i + r) % 2 ? EGG : CLAY, x + l, y + g, s - l - q, s - 2 * g, s * .23);
          p.type(INK, ch, x + s / 2, y + s / 2 + size * .25, size, 1, 'center');
        }));
      } };
  },
  here(d) {
    const e = el('section', 'block here on-ink'), h = el('h1'), up = flying(); e.append(h); let tick = null, mark = null, far = null, art = null;
    if (up) {
      const F = up.F, a = str(F.fromCity, 50) || str(F.from, 4), b = str(F.toCity, 50) || str(F.to, 4), t = el('p');
      h.textContent = hiya(a && b ? `I'm in the air between ${a} and ${b}` : "I'm in the air");
      far = el('div', 'far'); far.setAttribute('role', 'progressbar'); far.setAttribute('aria-label', 'How far along the flight is');
      e.append(far, t);
      tick = () => { const f = flying(); if (!f) return; t.textContent = `${span(f.gone)} in, ${span(f.left)} to go.`; far.setAttribute('aria-valuenow', Math.round(f.done * 100)); const n = Math.floor(f.done * 60), moved = tick.n !== undefined && tick.n !== n; tick.n = n; return moved; }; tick();
      const who = [str(F.airline, 60), str(F.number, 12)].filter(Boolean).join(' '), what = [num(F.distanceKm) ? dist(F.distanceKm) : '', str(F.aircraft, 60)].filter(Boolean).join(', ');
      for (const s of [who, what]) if (s) e.append(el('p', '', s + '.'));
    } else {
      const L = config.cubes.includes('location') ? d.location : null, city = str(L?.city, 60), country = str(L?.country, 60), place = [city, country].filter((v, i, a) => v && a.indexOf(v) === i).join(', ');
      if (!place) h.textContent = hiya();
      else if (isDay(L.updatedAt) && old(L.updatedAt)) h.textContent = `${hiya()} On ${niceDay(L.updatedAt)} I was in ${place}.`;
      else {
        h.textContent = hiya(`I'm in ${place}`);
        if (zoneOK(L.timezone)) { const t = el('p'); tick = () => { t.textContent = `It's ${clock()} here.`; }; tick(); e.append(t); }
        if (isDay(L.since) && L.since.slice(0, 10) <= today()) e.append(el('p', '', at(today()) === at(L.since) ? 'I got here today.' : `I've been here since ${niceDay(L.since)}.`));
      }
      const slug = plain(city).toLowerCase().replace(/ city$/, '').replace(/[^a-z]+/g, '-'); art = landmarks?.[slug] || landmarks?.[slug + '-city'];
      if (art) { mark = el('div', 'mark'); mark.setAttribute('role', 'img'); mark.setAttribute('aria-label', String(art[0])); e.append(mark); }
    }
    if (d.failed) e.append(el('p', '', "The latest isn't loading. Try again in a bit."));
    return { id: 'here', el: e, w: [8, 8, 11], tick,
      paint(p, u, b, R) {
        p.box(INK, b.x, b.y, b.w, b.h, R);
        if (mark) { const m = box(mark), g = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), t = document.createElementNS(g.namespaceURI, 'path'); t.setAttribute('d', art[1]); g.append(t); mark.append(g); const o = t.getBBox(), s = Math.min(m.h / (o.height + 3), m.w / (o.width + 3)); g.remove(); // up against the left edge, whatever shape the building is
          p.line(INK, art[1], m.x + (1.4 - o.x) * s, m.y + (1.4 - o.y) * s, s, 2.8, 0); }
        const f = far && flying(); if (f) { const a = box(far), s = a.w / 12, z = s * .9; // twelve cubes to the whole way, the last one still being printed
          for (let i = 0; i < 12; i++) { const x = a.x + i * s, w = z * Math.min(1, f.done * 12 - i); if (w > z * .1) { p.cut(INK, x, a.y, w, z, z * .27); p.box(CLAY, x, a.y, w, z, z * .27); } else p.cut(INK, x + z * .36, a.y + z * .36, z * .28, z * .28, z * .09); } }
      } };
  },
  weather(d) {
    const T = d.weather, t = num(T?.tempC); if (t === null || flying() || !d.location || old(dayOf(d.updatedAt)) || old(dayOf(d.location.updatedAt))) return null;
    const e = el('section', 'block weather on-dusk'), sky = el('div', 'sky'), temp = el('p', 'ink', String(deg(t))), hi = num(T.highC), lo = num(T.lowC), feels = num(T.feelsLikeC);
    temp.append(el('span', 'sr', ' degrees'));
    e.append(sky, temp, el('h2', '', str(T.summary, 60) || 'Weather'));
    if (feels !== null && deg(feels) !== deg(t)) e.append(el('p', '', `Feels like ${deg(feels)}°.`));
    if (hi !== null && lo !== null) e.append(el('p', '', `High ${deg(hi)}°, low ${deg(lo)}°.`));
    const hm = /^\d\d:\d\d$/; if (hm.test(T.sunrise) && hm.test(T.sunset)) e.append(el('p', '', `Sun up ${T.sunrise}, down ${T.sunset}.`));
    e.append(el('p', '', linked('Weather by Open-Meteo', 'https://open-meteo.com/'))); // its licence asks for this credit wherever the weather is shown
    const c = num(T.code) ?? -1;
    const kind = c < 0 ? 'none' : c < 2 ? 'clear' : c < 4 ? 'cloud' : c < 50 ? 'fog' : c < 70 || (c > 79 && c < 83) ? 'rain' : c < 80 || (c > 84 && c < 87) ? 'snow' : 'storm';
    if (kind === 'none') sky.remove();
    return { id: 'weather', el: e, hue: 'dusk', first: .5, w: [7, 7, 8],
      paint(p, u, b, R) {
        p.box(DUSK, b.x, b.y, b.w, b.h, R);
        const a = setInk(p, paperOnDusk ? DUSK : INK, temp, paperOnDusk ? 0 : 1), size = a.size, dx = a.x + a.w + size * .02, dy = a.mid - size * .25, ds = size * .2;
        if (paperOnDusk) p.cut(DUSK, dx, dy, ds, ds, ds * .3); else p.box(INK, dx, dy, ds, ds, ds * .3);
        if (kind === 'none') return;
        const s = box(sky), q = s.h, put = (ink, x, y, w, h, r) => { p.cut(DUSK, x, y, w, h, r); p.box(ink, x, y, w, h, r); };
        if (kind === 'clear') { if (T.isDay === false) { put(EGG, s.x, s.y, q, q, q * .27); p.cut(EGG, s.x + q * .42, s.y - q * .08, q * .7, q * .7, q * .2); p.box(DUSK, s.x + q * .42, s.y - q * .08, q * .7, q * .7, q * .2); }
          else { put(CLAY, s.x, s.y, q, q, q * .27); p.bare(s.x + q * .17, s.y + q * .17, q * .66, q * .66, q * .17); p.box(CLAY, s.x + q * .31, s.y + q * .31, q * .38, q * .38, q * .1); } }
        if (kind === 'cloud') [[0, .4, .6, EGG], [.5, 0, 1, EGG], [1.36, .32, .68, CLAY]].forEach(([x, y, z, k]) => put(k, s.x + x * q, s.y + y * q, z * q, z * q, z * q * .27));
        if (kind === 'fog') for (let i = 0; i < 4; i++) put(EGG, s.x + (i % 2) * u * .8, s.y + i * q * .27, s.w - u * .8, q * .16, q);
        const wet = kind === 'rain' || kind === 'storm', cols = Math.floor(s.w / (u * (kind === 'snow' ? .5 : .62)));
        if (wet || kind === 'snow') for (let j = 0; j < 3; j++) for (let i = 0; i < cols - (j % 2); i++) {
          const x = s.x + (i + (j % 2) / 2) * (s.w / cols), y = s.y + j * q * .36;
          if (wet) put((i * 3 + j) % 5 ? EGG : CLAY, x, y, u * .24, q * .28, u); else if ((i + j * 2) % 3) p.cut(DUSK, x, y, u * .3, u * .3, u * .09);
        }
        if (kind === 'storm') [[.5, 0], [.42, .33], [.5, .33], [.42, .66]].forEach(([x, y]) => put(CLAY, s.x + s.w * x, s.y + q * y, q * .32, q * .32, q * .08));
      } };
  },
  upTo(d) {
    const T = d.upTo, text = str(T?.text, 400), items = list(T?.items).map(i => str(i, 140)).filter(Boolean).slice(0, 6); if (!text && !items.length) return null;
    const e = el('section', 'block upto on-egg'); e.append(el('h2', '', "What I'm up to")); if (text) e.append(el('p', '', text));
    if (items.length) e.append(el('ul', '', ...items.map(i => el('li', '', el('span', '', i)))));
    if (old(dayOf(T.updatedAt))) e.append(el('p', '', `I wrote this on ${niceDay(T.updatedAt)}.`));
    return { id: 'upTo', el: e, hue: 'egg', first: .8, w: [9, 9, 11], paint(p, u, b, R) { p.box(EGG, b.x, b.y, b.w, b.h, R); } };
  },
  steps(d) {
    const S = d.steps; if (!S) return null;
    const day = dayOf(S.asOf), n = num(S.today), week = list(S.week?.days).filter(x => isDay(x.date) && num(x.steps) !== null).slice(-7), ref = day || today();
    const mean = v => num(v?.dailyAverage) || null, avg = [[old(ref) ? 'that week' : 'this week', S.week], ...toDate(ref, S.month, S.year, mean)].map(([l, v]) => [l, mean(v)]).filter(v => v[1]);
    if (n === null && !week.length && !avg.length) return null;
    const e = el('section', 'block steps'), words = el('p'); let big = null, chart = null;
    if (n !== null) e.append(big = el('p', 'ink', String(Math.round(n))), el('h2', '', ref === today() ? (n === 1 ? 'step today' : 'steps today') : `steps on ${niceDay(ref)}`)); else e.append(el('h2', '', 'Steps'));
    const top = Math.max(1, ...week.map(w => w.steps)), unit = [500, 1000, 2000, 2500, 5000, 10000, 20000].find(v => top / v <= 5) || 50000, rows = top / unit;
    if (week.length > 1) {
      chart = el('div', 'chart'); chart.setAttribute('role', 'img'); chart.setAttribute('aria-label', week.map(w => `${niceDay(w.date)}, ${n0(w.steps)} steps`).join('. '));
      week.forEach(w => chart.append(el('i', '', inUTC(w.date, { weekday: 'short' })))); e.append(chart);
    }
    if (avg.length) e.append(el('p', '', `I average ${and(avg.map(([l, v], i) => `${n0(v)}${i ? '' : ' a day'} ${l}`))}.`));
    if (chart) e.append(el('p', '', `One cube is ${n0(unit)} steps.`));
    return { id: 'steps', el: e, hue: 'egg', w: [10, 10, 11],
      size(u) { if (chart) chart.style.paddingTop = rows * chart.clientWidth / 7 + 'px'; },
      paint(p, u, b, R) {
        p.box(EGG, b.x, b.y, b.w, b.h, R, .45, GRAIN);
        if (big) setInk(p, INK, big);
        if (chart) [...chart.children].forEach((c, i) => { const q = box(c), s = q.w, g = u * .035; for (let k = 0, left = week[i].steps / unit; left > .12; k++, left--) { const h = (s - 2 * g) * Math.min(1, left), y = q.y - k * s - g - h; p.cut(EGG, q.x + g, y, q.w - 2 * g, h, s * .25); p.box(CLAY, q.x + g, y, q.w - 2 * g, h, s * .25); } });
      } };
  },
  flights(d) {
    const F = d.flights?.latest; if (!F) return null;
    const a = str(F.fromCity, 50) || str(F.from, 4), z = str(F.toCity, 50) || str(F.to, 4); if (!a || !z) return null;
    const e = el('section', 'block flight on-dusk'), A = code(F.from), B = code(F.to); let route = null;
    e.append(el('h2', '', `I last flew from ${a} to ${z}`));
    if (A && B) { route = [el('span', 'ink', A), el('span', 'way'), el('span', 'ink', B)]; const r = el('p', 'route', ...route); r.setAttribute('aria-hidden', 'true'); e.append(r); }
    const km = num(F.distanceKm), min = num(F.durationMin), late = num(F.delayMin);
    for (const s of [[isDay(F.date) ? niceDay(F.date) : '', [str(F.airline, 60), str(F.number, 12)].filter(Boolean).join(' ')], [[km ? dist(km) : '', min ? span(min) : ''].filter(Boolean).join(' in '), str(F.aircraft, 60)]]) { const t = s.filter(Boolean).join(', '); if (t) e.append(el('p', '', t + '.')); }
    if (late !== null) e.append(el('p', '', late > 4 ? `Landed ${n0(late)} minutes late.` : late < -4 ? `Landed ${n0(-late)} minutes early.` : 'Landed on time.'));
    return { id: 'flights', el: e, hue: 'dusk', w: [11, 11, 12],
      paint(p, u, b, R) {
        p.box(DUSK, b.x, b.y, b.w, b.h, R);
        if (!route) return; for (const c of [route[0], route[2]]) setInk(p, paperOnDusk ? DUSK : INK, c, paperOnDusk ? 0 : 1);
        const w = box(route[1]), n = Math.max(2, Math.floor(w.w / (u * .42))), s = w.w / n, z = Math.min(s * .84, u * .5); // the way there, climbing and coming down
        for (let i = 0; i < n; i++) { const y = w.y + (w.h - z) * (1 - Math.sin((i + .5) / n * Math.PI)); p.cut(DUSK, w.x + i * s, y, z, z, z * .27); p.box(i % 2 ? EGG : CLAY, w.x + i * s, y, z, z, z * .27); }
      } };
  },
  countries(d, all) {
    if (!year) return null;
    const e = el('section', 'block year'), names = Object.keys(all), Y = all[year], pick = el('div', 'switch'); e.setAttribute('aria-label', 'Countries by year');
    const btn = names.length > 1 ? names.map(y => { const b = el('button', 'ink', y); b.type = 'button'; b.setAttribute('aria-pressed', y === year); b.onclick = () => { if (y === year) return; const was = state(); year = y; only = null; remake(was); [...blocksEl.querySelectorAll('.switch button')].find(q => q.textContent === y)?.focus({ preventScroll: true }); }; return b; }) : [el('h2', 'ink', year)];
    pick.append(...btn); e.append(pick);
    const C = Y.countries, known = Y.known, done = Y.elapsed >= Y.total;
    e.append(el('h2', '', C.length ? many(C.length, 'country', 'countries') : 'No days filled in yet'));
    const all1 = C.length === 1 && known === Y.elapsed, said = !C.length ? '' : all1 ? (done ? `All ${known} days in ${the(C[0].name)}.` : known === 1 ? `One day in, spent in ${the(C[0].name)}.` : `${known} days in, all ${known} in ${the(C[0].name)}.`) : done ? '' : `${many(Y.elapsed, 'day')} in.`;
    if (said) e.append(el('p', '', said));
    if (known < Y.elapsed) e.append(el('p', '', `${many(Y.elapsed - known, 'day')} I'm not sure about, left blank.`));
    const ul = el('ul'), sw = [];
    C.forEach(c => { const i = el('i'), b = el('button', '', i, el('span', '', el('span', '', c.name), el('span', 'n', String(c.days)))); b.type = 'button'; b.setAttribute('aria-pressed', only === c.code); b.setAttribute('aria-label', `${c.name}, ${many(c.days, 'day')}. Show only these days`);
      b.onclick = () => { const was = state(); only = only === c.code ? null : c.code; press1(); hideLabel(); print(was); }; b.code = c.code; sw.push([c.code, i]); ul.append(el('li', '', b)); });
    if (C.length === 1) ul.className = 'one'; if (C.length) e.append(ul); e.style.setProperty('--cols', C.length > 7 ? 2 : 1); e.style.setProperty('--cube', [0, 3.4, 2, 1.5][C.length] || .86);
    const F = Y.flights, fl = num(F?.count);
    if (fl !== null) e.append(el('p', '', fl ? [many(fl, 'flight'), num(F.distanceKm) ? dist(F.distanceKm) : '', num(F.hoursInAir) ? `${many(Math.round(F.hoursInAir), 'hour')} in the air` : ''].filter(Boolean).join(', ') + '.' : done ? 'No flights.' : 'No flights yet.'));
    return { id: 'countries', el: e, w: Object.values(all).some(y => y.countries.length > 7) ? [13, 13, 13] : [8, 8, 10], bare: true, rows: C.length,
      paint(p, u) {
        btn.forEach((b, i) => { const q = box(b), on = names[i] === year; if (names.length > 1) { p.box(on ? INK : EGG, q.x, q.y, q.w, q.h, u * .45); setInk(p, INK, b, on ? 0 : 1); } else setInk(p, INK, b); });
        sw.forEach(([c, i]) => { const q = box(i); face(p, c, q.x, q.y, q.w);
          if (C.length === 1 && q.w > u * 2) { const f = FACES[(faceOf.get(c) ?? 0) % 10], dark = f.some(([k, t]) => k === INK || (k === DUSK && t === 1 && paperOnDusk)), t = String(C[0].days), z = q.w * (t.length > 2 ? .48 : .62), mid = [q.x + q.w / 2, q.y + q.w / 2 + z * .25];
            if (dark) for (const k of [INK, DUSK, CLAY, EGG]) p.type(k, t, ...mid, z, 0, 'center'); else p.type(INK, t, ...mid, z, 1, 'center'); } });
      } };
  },
  music(d) {
    const M = d.music, track = str(M?.track, 120), tops = list(M?.topArtists).map(a => str(a.name, 60)).filter(Boolean).slice(0, 3); if (!track && !tops.length) return null;
    const e = el('section', 'block music'), art = el('div', 'art'), words = el('div', 'words'), src = safe(M.artworkUrl, 'art'), when = dayOf(M.playedAt);
    if (src) art.append(picture(src));
    if (track) {
      const live = M.nowPlaying === true && !old(dayOf(d.updatedAt)), by = str(M.artist, 100);
      words.append(el('h2', track.length > 36 ? 'long' : '', live ? "I'm playing " : 'I last played ', linked(track, safe(M.url, 'music')))); if (by) words.append(el('p', '', `By ${by}${!live && old(when) ? `, on ${niceDay(when)}` : ''}.`));
    } else words.append(el('h2', '', 'Music'));
    if (tops.length) words.append(el('p', '', `Most played: ${and(tops)}.`));
    e.append(art, words);
    return { id: 'music', el: e, hue: 'dusk', w: [11, 11, 12],
      paint(p, u, b, R) {
        const t = u * .55, a = box(art), s = a.w, r = u * .8, x = a.x + s + t; p.box(DUSK, b.x, b.y, b.w, b.h, R * 1.2, .45, DOT);
        p.cut(DUSK, x, b.y + t, b.x + b.w - t - x, b.h - 2 * t, r); p.cut(DUSK, a.x, a.y, s, s, r); p.box(CLAY, a.x, a.y, s, s, r, art.firstChild ? .6 : 1, GRAIN);
        if (!art.firstChild) { p.box(EGG, a.x + s * .16, a.y + s * .16, s * .68, s * .68, s * .16); p.box(DUSK, a.x + s * .32, a.y + s * .32, s * .36, s * .36, s * .09); p.bare(a.x + s * .45, a.y + s * .45, s * .1, s * .1, s * .03); }
      } };
  },
  films(d) {
    const F = d.films, seen = list(F?.recent).filter(f => str(f.title)).slice(0, 5), count = num(F?.yearCount); if (!seen.length && !count) return null;
    const e = el('section', 'block films on-ink'), pics = seen.map(f => safe(f.posterUrl, 'poster')).filter(Boolean).slice(0, 4), rated = [], frames = [];
    e.append(el('h2', '', 'Films I watched'));
    if (pics.length) { const row = el('div', 'posters'); pics.forEach(src => { const f = el('div', '', picture(src)); frames.push(f); row.append(f); }); e.append(row); }
    if (seen.length) e.append(el('ul', '', ...seen.map(f => { const r = num(f.rating), li = el('li', '', el('span', '', linked(str(f.title, 120), safe(f.url, 'film')))); if (r > 0 && r <= 5) { const i = el('i'); i.setAttribute('role', 'img'); i.setAttribute('aria-label', `${n1(r)} out of 5`); li.append(i); rated.push([i, r]); } return li; })));
    if (count) e.append(el('p', '', `${many(count, 'film')} so far in ${today().slice(0, 4)}.`));
    return { id: 'films', el: e, w: [10, 10, 12],
      paint(p, u, b, R) {
        p.box(INK, b.x, b.y, b.w, b.h, R);
        frames.forEach(f => { if (f.firstChild) { const q = box(f); p.cut(INK, q.x, q.y, q.w, q.h, u * .35); p.box(CLAY, q.x, q.y, q.w, q.h, u * .35, .6, GRAIN); } });
        rated.forEach(([i, r]) => { const q = box(i), s = q.w / 5, z = q.h; for (let k = 0; k < 5; k++) { const part = Math.min(1, r - k); // a half is half a cube, and what's missing is a dot
          if (part > .2) { p.cut(INK, q.x + k * s, q.y, z * part, z, z * .27); p.box(CLAY, q.x + k * s, q.y, z * part, z, z * .27); } else p.cut(INK, q.x + k * s + z * .36, q.y + z * .36, z * .28, z * .28, z * .1); } });
      } };
  },
  meetings(d) {
    const M = d.meetings, ok = v => num(v?.count) !== null, wk = ok(M?.week) ? M.week : null; if (!M || ![M.week, M.month, M.year].some(ok)) return null;
    const e = el('section', 'block meetings'), ref = dayOf(M.updatedAt) || today(), late = old(ref); let big = null;
    const time = v => num(v.hours) ? `, ${many(v.hours, 'hour')}` : '';
    if (wk) e.append(big = el('p', 'ink', n0(wk.count)), el('h2', '', `${wk.count === 1 ? 'meeting' : 'meetings'} ${late ? `in the week to ${niceDay(ref)}` : 'this week'}${time(wk)}`)); else e.append(el('h2', '', 'Meetings'));
    for (const [l, v] of toDate(ref, M.month, M.year, v => ok(v) ? `${v.count} ${num(v.hours)}` : null)) e.append(el('p', '', `${n0(v.count)} ${l}${time(v)}.`));
    return { id: 'meetings', el: e, hue: 'clay', w: [8, 8, 10],
      paint(p, u, b, R) { const t = u * .7; p.box(CLAY, b.x, b.y, b.w, b.h, R * 1.25); p.cut(CLAY, b.x + t, b.y + t, b.w - 2 * t, b.h - 2 * t, R * .75); if (big) setInk(p, INK, big); } };
  },
  foot(d) {
    const e = el('footer', 'block foot'), day = dayOf(d.updatedAt); if (d.sample) e.append(el('p', '', 'Sample data. None of this is real.'));
    if (day) e.append(el('p', '', old(day) ? `Last updated on ${niceDay(day)}, so things may have moved on.` : `Updated on ${niceDay(day)}.`));
    try { const u = new URL(config.homeUrl, location.href); if (/^https?:$/.test(u.protocol)) { const a = el('a', '', u.hostname); a.href = u.href; e.append(el('p', '', a)); } } catch {}
    return { id: 'foot', el: e, w: [9, 9, 11], bare: true, paint() {} };
  },
};
const press1 = () => blocksEl.querySelectorAll('.year li button').forEach(b => b.setAttribute('aria-pressed', only === b.code));

/* ---------- The years, cleaned up ---------- */
function readYears(raw) {
  const out = {}, codeOK = c => /^[A-Z]{2}$/.test(c);
  for (const y of Object.keys(raw || {}).filter(k => /^20\d\d$/.test(k)).sort()) {
    const r = raw[y]; if (!r) continue;
    const start = Date.UTC(+y, 0, 1), total = (Date.UTC(+y + 1, 0, 1) - start) / DAY, elapsed = Math.max(0, Math.min(total, num(r.daysElapsed) ?? 0));
    const countries = list(r.countries).map(c => ({ code: str(c.countryCode, 2).toUpperCase(), name: str(c.country, 60) || str(c.countryCode, 2), days: num(c.days) ?? 0 })).filter(c => codeOK(c.code) && c.days > 0).sort((a, b) => b.days - a.days);
    const days = Array.from({ length: total }, (_, i) => ({ date: iso(start + i * DAY), ahead: i >= elapsed }));
    for (const t of list(r.timeline)) if (isDay(t.from) && isDay(t.to) && codeOK(t.countryCode)) for (let i = Math.max(0, (at(t.from) - start) / DAY), end = Math.min(elapsed - 1, (at(t.to) - start) / DAY); i <= end; i++) { days[i].code = t.countryCode; days[i].city = str(t.city, 60); }
    out[y] = { days, total, elapsed, countries, known: num(r.daysKnown) ?? days.filter(q => q.code).length, flights: r.flights, names: new Map(countries.map(c => [c.code, c.name])) };
  }
  return out;
}

/* ---------- Layout: blocks go down on the grid first, then the year takes every square that's left ---------- */
let years = {}, blocks = [], cells = [], U = 40, W = 0, H = 0, N = 36, gap = 2;
const showDays = () => year && config.cubes.includes('days');

/* Each block takes the highest place it fits, then the leftmost, with at least a day between it and its neighbours */
function pack(items, n, edge, air, first) { // air: rows of days left between blocks, one above the other
  const out = first.map(b => ({ ...b })); let bottom = Math.max(...out.map(b => b.r + b.h));
  for (const b of items) {
    spot: for (let r = 1; ; r++) for (let c = edge; c + b.w <= n - edge; c++)
      if (out.every(o => c + b.w + 1 <= o.c || o.c + o.w + 1 <= c || r + b.h + air <= o.r || o.r + o.h + air <= r)) { out.push({ id: b.id, w: b.w, h: b.h, c, r }); bottom = Math.max(bottom, r + b.h); break spot; }
  }
  const right = Math.max(...out.map(b => b.c + b.w)), low = out.reduce((s, b) => s + (b.r + b.h) * b.w, 0) / out.reduce((s, b) => s + b.w, 0);
  return { out, bottom, score: bottom * 10 + (n - edge - right) * 2 + low };
}
/* Swap blocks, and try each a little wider or narrower, while it makes a tighter sheet. Early blocks stay near the top,
   and blocks in the same ink stay apart. */
function tidy(items, n, edge, first) {
  const cost = o => {
    const t = pack(o, n, edge, 1, first), hue = Object.fromEntries(o.map(b => [b.id, b.hue]));
    o.forEach((b, i) => { t.score += Math.abs(i - items.findIndex(q => q.id === b.id)) * .4 + (b.first || 0) * t.out.find(q => q.id === b.id).r; });
    for (const p of t.out) for (const q of t.out) if (p.id < q.id && hue[p.id] && hue[p.id] === hue[q.id] && p.c <= q.c + q.w + 1 && q.c <= p.c + p.w + 1 && p.r <= q.r + q.h + 1 && q.r <= p.r + p.h + 1) t.score += 6;
    t.order = o; return t;
  };
  let best = null;
  for (let turn = 0; turn < Math.max(1, Math.min(4, items.length)); turn++) {
    let here = cost([...items.slice(turn), ...items.slice(0, turn)]);
    for (let again = true, round = 0; again && round < 5; round++) {
      again = false; const go = o => { const t = cost(o); if (t.score < here.score - .01) { here = t; again = true; } };
      for (let i = 0; i < items.length; i++) { for (let j = i + 1; j < items.length; j++) { const o = here.order.slice(); [o[i], o[j]] = [o[j], o[i]]; go(o); } for (const z of here.order[i].sizes) { const o = here.order.slice(); o[i] = { ...o[i], ...z }; go(o); } }
    }
    if (!best || here.score < best.score) best = here;
  }
  return best;
}
const lastRow = (placed, n, count) => { let r = 0; for (; count > 0; r++) { let free = n; for (const b of placed) if (r >= b.r && r < b.r + b.h) free -= b.w; count -= free; } return r; };

/* Big numbers shrink only when they have too many digits for their block */
function fitNumber(e) {
  const n = e.querySelector(':scope > .ink'); if (!n) return; n.style.fontSize = '';
  const cs = getComputedStyle(e), room = e.clientWidth - parseFloat(cs.paddingLeft) * 2, need = parseFloat(getComputedStyle(n).fontSize) * .625 * (n.firstChild.length + (e.classList.contains('weather') ? .4 : 0));
  if (need > room) n.style.fontSize = parseFloat(getComputedStyle(n).fontSize) * room / need + 'px';
}

function layout() {
  const vw = root.clientWidth, phone = vw < 620, size = phone ? 2 : vw < 1080 ? 1 : 0;
  W = Math.min(vw, 1840); N = phone ? (vw < 350 ? 12 : 13) : size ? Math.round(W / 37) : Math.max(29, Math.min(38, Math.round(W / 40)));
  U = W / N; gap = U * .055;
  const text = Math.max(16, Math.min(19, U * .43));
  for (const [k, v] of [['u', U], ['text', text], ['big', text * 1.62], ['pad', phone ? 17 : U * .52]]) root.style.setProperty('--' + k, v + 'px');
  sheet.style.width = W + 'px';
  const by = Object.fromEntries(blocks.map(b => [b.id, b])), edge = phone ? 0 : 1, T = by.tiles, me = by.here, F = by.foot, inner = N - 2 * edge, tall = e => Math.ceil((e.offsetHeight + 2 * gap) / U - .04);
  const total = showDays() ? Math.max(...Object.values(years).map(y => y.total)) : 0;
  if (phone) T.fit(N, 9, 4.33); else { T.fit(inner - me.W[size] - 1, 6, 6); if (T.s < 3) T.fit(inner, 7, 5); }
  const measure = (b, w) => { b.w = w; b.el.style.width = w * U - 2 * gap + 'px'; b.el.style.height = 'auto'; fitNumber(b.el); b.size?.(U); b.h = Math.max(tall(b.el), b.bare ? 0 : Math.round(w * .5)); return { w, h: b.h }; };
  for (const b of blocks) if (b !== T) { const w = Math.min(inner, b.W[size]); b.sizes = phone || b.bare || b === me ? [] : [1, 2].filter(k => w + k <= inner).map(k => measure(b, w + k)); b.sizes.push(measure(b, w)); }
  const Y = by.countries; if (Y) { const spare = yearHeight(Y, tall) - Y.h; if (spare > 0) { Y.h += spare; if (Y.rows && Y.rows < 8) Y.el.style.setProperty('--cube', Math.min(Y.rows > 1 ? 3 : 6.9, +Y.el.style.getPropertyValue('--cube') + (Y.h - (Y.el.offsetHeight + 2 * gap) / U - .1) / Y.rows)); } Y.sizes = [{ w: Y.w, h: Y.h }]; }
  const rest = blocks.filter(b => b !== T && b !== me && b !== F); let placed;
  if (phone) { // one after another, leaning left then right, with the year running down whichever side is free
    const run = air => { let r = 1; const out = [T, me, ...rest].map((b, i) => { const q = { id: b.id, w: b.w, h: b.h, c: b === T ? Math.floor((N - b.w) / 2) : i % 2 ? 0 : N - b.w, r }; r += b.h + (b === T ? 1 : air); return q; }); return { out, bottom: r - air }; };
    placed = run(1); for (let a = 2; total && a < 9; a++) { const t = run(a); if (t.bottom > lastRow(t.out, N, total) - 1) break; placed = t; }
  } else {
    const first = [{ id: 'tiles', w: T.w, h: T.h, c: edge, r: 1 }], others = rest.slice();
    if (T.w + me.w + 1 <= inner) { if (T.w + me.w + 1 < inner) me.w = Math.min(inner - T.w - 1, me.w + 3); me.h = Math.max(me.h, T.h); first.push({ id: 'here', w: me.w, h: me.h, c: N - edge - me.w, r: 1 }); } else first.push({ id: 'here', w: me.w, h: me.h, c: edge, r: T.h + 2 });
    placed = tidy(others, N, edge, first); const order = placed.order || []; for (let a = 2; total && a < 9; a++) { const t = pack(order, N, edge, a, first); if (t.bottom > lastRow(t.out, N, total) - 1) break; placed = t; }
    // The last block in each row moves over to the right-hand edge
    for (const b of placed.out) if (b.id !== 'tiles' && !placed.out.some(o => o !== b && o.c >= b.c + b.w && o.r < b.r + b.h + 1 && o.r + o.h + 1 > b.r)) b.c = N - edge - b.w;
    // and the ones at the bottom stretch a little to finish level
    for (const b of placed.out) { const d = placed.bottom - b.r - b.h; if (d > 0 && d < 3 && b.id !== 'tiles' && !placed.out.some(o => o !== b && o.r >= b.r + b.h && o.c < b.c + b.w + 1 && o.c + o.w + 1 > b.c)) b.h += d; }
  }
  for (const q of placed.out) Object.assign(by[q.id], q);
  const solid = new Set(); for (const q of placed.out) for (let i = 0; i < q.w; i++) for (let j = 0; j < q.h; j++) solid.add((q.r + j) * N + q.c + i);
  const enough = Math.max(placed.bottom + 1, Math.ceil((innerHeight / U) - F.h - .5)); let i = 0; cells = [];
  for (; total ? cells.length < total : i < N * enough; i++) if (!solid.has(i)) cells.push([i % N, Math.floor(i / N)]);
  // The footer takes the first clear space after the last day
  const end = Math.max(placed.bottom, Math.ceil(i / N)), clear = (c, r) => (r * N + c > i || i % N === 0) && r * N + c >= i && placed.out.every(o => c + F.w <= o.c || o.c + o.w <= c || r + F.h <= o.r || o.r + o.h <= r);
  F.r = end; F.c = phone ? 0 : N - edge - F.w;
  if (!phone) spot: for (let r = Math.floor(i / N); r <= end; r++) for (let c = N - edge - F.w; c >= edge; c--) if (clear(c, r)) { F.r = r; F.c = c; break spot; }
  H = Math.ceil((Math.max(F.r + F.h, end) + (phone ? .4 : 1)) * U); sheet.style.height = H + 'px';
  for (const b of blocks) Object.assign(b.el.style, { left: b.c * U + gap + 'px', top: b.r * U + gap + 'px', width: b.w * U - 2 * gap + 'px', height: b.h * U - 2 * gap + 'px' });
}
/* The countries block is always as tall as its longest year, so switching never moves the rest of the page */
function yearHeight(b, tall) {
  const mine = year; let h = 0;
  for (const y of Object.keys(years)) if (y !== mine) { year = y; const e = MAKE.countries(data, years).el; e.style.width = b.el.style.width; blocksEl.append(e); h = Math.max(h, tall(e)); e.remove(); }
  year = mine; return h;
}

const state = () => ({ year, only });
function drawing(s) {
  return p => {
    const Y = showDays() ? years[s.year] : null, c = U - 2 * gap;
    cells.forEach(([x, y], i) => {
      const d = Y?.days[i], X = x * U + gap, V = y * U + gap, dot = () => { const z = U * .16; p.box(INK, X + (c - z) / 2, V + (c - z) / 2, z, z, z * .3); };
      if (!d) { if (!Y) dot(); return; }
      const month = d.date.endsWith('-01');
      if (d.ahead || (s.only && d.code !== s.only)) { if (!month) dot(); }
      else if (d.code) { face(p, d.code, X, V, c); if (month) p.bare(X + c * .1, V + c * .1, c * .8, c * .8, c * .19); }
      else { p.box(INK, X + 1, V + 1, c - 2, c - 2, c * .27); p.cut(INK, X + 2.8, V + 2.8, c - 5.6, c - 5.6, c * .23); }
    });
    for (const b of blocks) { b.paint(p, U, { x: b.c * U + gap, y: b.r * U + gap, w: b.w * U - 2 * gap, h: b.h * U - 2 * gap }, U * .95);
      if (b.bare || !b.el.matches('.on-ink,.on-dusk')) continue;
      const t = [...b.el.querySelectorAll('h1,h2,p:not(.ink):not(.route),li')].filter(e => e.textContent).map(textBox); if (!t.length) continue;
      const x = Math.min(...t.map(q => q.x)), y = Math.min(...t.map(q => q.y)), w = Math.max(...t.map(q => q.x + q.w)) - x, h = Math.max(...t.map(q => q.y + q.h)) - y; for (const i of [INK, DUSK]) p.smooth(i, x, y, w, h); }
  };
}
function print(from) { press.print(W, H, drawing(state()), from === 'paper' ? () => {} : from && drawing(from)); }

/* ---------- Which day is that? One control for the whole year: point, tap, or use the arrow keys ---------- */
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
let day = -1, ring = null, tapped = -1, touch = 'mouse'; // WebKit can call the click after a tap a mouse, so go by what pressed down
const lastDay = () => Math.max(0, years[year].elapsed - 1);
function dressDays() {
  daysEl.hidden = !showDays(); daysEl.textContent = ''; if (daysEl.hidden) return;
  const Y = years[year];
  for (const [k, v] of Object.entries({ role: 'slider', tabindex: '0', 'aria-label': `Days of ${year}`, 'aria-valuemin': 1, 'aria-valuemax': Y.total, 'aria-valuenow': lastDay() + 1, 'aria-valuetext': dayText(lastDay()) })) daysEl.setAttribute(k, v);
  Y.days.forEach((d, i) => { if (!d.date.endsWith('-01') || !cells[i]) return; const m = el('span', 'month', MONTHS[+d.date.slice(5, 7) - 1]); m.style.left = cells[i][0] * U + 'px'; m.style.top = cells[i][1] * U + 'px'; daysEl.append(m); });
}
function dayText(i) {
  const Y = years[year], d = Y.days[i], when = inUTC(d.date, { day: 'numeric', month: 'long' }), n = Y.names.get(d.code) || d.code;
  return d.ahead ? `${when}, still to come` : !d.code ? `${when}, not sure where` : [when, d.city, d.city === n ? '' : n].filter(Boolean).join(', ');
}
function showDay(i) {
  if (!cells[i] || !years[year]?.days[i]) return hideLabel();
  day = i; label.textContent = dayText(i); label.hidden = false;
  if (!ring) { ring = el('div'); ring.id = 'ring'; sheet.append(ring); } ring.hidden = false;
  const [x, y] = cells[i]; Object.assign(ring.style, { left: x * U - 1 + 'px', top: y * U - 1 + 'px', width: U + 2 + 'px', height: U + 2 + 'px', borderRadius: U * .3 + 'px' });
  const w = label.offsetWidth, up = y * U - label.offsetHeight - 6;
  label.style.left = Math.max(6, Math.min(W - w - 6, x * U + U / 2 - w / 2)) + 'px'; label.style.top = (up > scrollY ? up : (y + 1) * U + 6) + 'px';
  daysEl.setAttribute('aria-valuenow', i + 1); daysEl.setAttribute('aria-valuetext', dayText(i));
}
function hideLabel() { day = -1; label.hidden = true; if (ring) ring.hidden = true; }
const dayAt = e => { const b = sheet.getBoundingClientRect(), x = Math.floor((e.clientX - b.left) / U), y = Math.floor((e.clientY - b.top) / U); return cells.findIndex(c => c[0] === x && c[1] === y); };
daysEl.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { const i = dayAt(e); if (i !== day) showDay(i); } });
daysEl.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hideLabel(); });
daysEl.addEventListener('pointerdown', e => { touch = e.pointerType; });
daysEl.addEventListener('mousedown', e => e.preventDefault()); // pointing at a day shouldn't take the focus
daysEl.addEventListener('click', e => { if (touch === 'mouse') return; const i = dayAt(e); if (i < 0 || i === tapped) { tapped = -1; hideLabel(); } else { tapped = i; showDay(i); } });
document.addEventListener('click', e => { if (!daysEl.contains(e.target)) { tapped = -1; hideLabel(); } });
daysEl.addEventListener('focus', () => showDay(day < 0 ? lastDay() : day));
daysEl.addEventListener('blur', hideLabel);
daysEl.addEventListener('keydown', e => {
  const n = years[year].total, i = day < 0 ? lastDay() : day;
  const row = d => { const [x, y] = cells[i]; let best = i, near = 1e9; cells.forEach((c, k) => { if (k < n && Math.sign(c[1] - y) === d) { const q = Math.abs(c[1] - y) * 100 + Math.abs(c[0] - x); if (q < near) { near = q; best = k; } } }); return best; };
  const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: n - 1, PageDown: i + 30, PageUp: i - 30 }[e.key] ?? (e.key === 'ArrowDown' ? row(1) : e.key === 'ArrowUp' ? row(-1) : null);
  if (to === null) return; e.preventDefault(); showDay(Math.max(0, Math.min(n - 1, to))); ring.scrollIntoView({ block: 'nearest' });
});
addEventListener('keydown', e => { if (e.key !== 'Escape') return; hideLabel(); if (only) { const was = state(); only = null; press1(); print(was); } });

/* ---------- Putting it together ---------- */
function remake(from) {
  hideLabel(); tapped = -1; blocksEl.textContent = '';
  const order = config.cubes.filter(id => MAKE[id] && !['tiles', 'here', 'foot'].includes(id));
  blocks = ['tiles', 'here', ...order, 'foot'].map(id => MAKE[id](data, years)).filter(Boolean);
  for (const b of blocks) { b.W = b.w; blocksEl.append(b.el); }
  layout(); dressDays(); print(from);
}
const json = u => fetch(u, { cache: 'no-cache' }).then(r => { if (!r.ok) throw Error(r.status); return r.json(); });
async function read() {
  try { const d = await json(SOURCE); if (!d || typeof d !== 'object') throw 0; data = d; } catch { if (!data.updatedAt) data = { failed: true }; }
  if (zoneOK(data.location?.timezone)) zone = data.location.timezone;
  if (data.location && !landmarks) landmarks = await json(HOME + 'assets/landmarks.json').catch(() => null);
  years = readYears(data.years); year = Object.keys(years).at(-1) ?? null; only = null;
  const sum = new Map(); for (const y of Object.values(years)) for (const c of y.countries) sum.set(c.code, (sum.get(c.code) || 0) + c.days);
  faceOf = new Map([...sum].sort((a, b) => b[1] - a[1]).map(([c], i) => [c, i])); // most days first, and the same print in every year
}
async function setUp() {
  const c = await json(HOME + 'config.json').catch(() => ({})), hex = /^#[0-9a-f]{6}$/i;
  for (const k of ['name', 'title', 'description', 'homeUrl']) if (typeof c[k] === 'string') config[k] = c[k].slice(0, 200);
  for (const k in config.palette) if (hex.test(c.palette?.[k])) config.palette[k] = c.palette[k];
  Object.assign(config.units, c.units); config.units.distance = String(config.units.distance);
  if (Array.isArray(c.cubes)) config.cubes = [...new Set(c.cubes)];
  if (config.title) document.title = config.title; if (config.description) $('meta[name=description]').content = config.description;
  colours();
}
async function start() {
  root.classList.add('wet');
  const fonts = Promise.race([Promise.allSettled(['700 40px Cube', '700 40px "Cube stand-in"', '600 18px "Familjen Grotesk"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]);
  await Promise.all([setUp(), read(), fonts]);
  remake('paper'); root.classList.remove('wet');
  const again = () => { hideLabel(); layout(); dressDays(); print(); };
  let wide = root.clientWidth, wait; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { if (root.clientWidth !== wide) { wide = root.clientWidth; again(); } }, 120); });
  document.fonts.addEventListener('loadingdone', () => { const h = H; again(); return h; });
  // The clock and the flight move on the minute, and stop while nobody's looking
  let timer, up = !!flying();
  const tick = async () => {
    clearTimeout(timer); if (document.hidden) return;
    if (up !== !!flying()) { up = !!flying(); await read(); up = !!flying(); remake(state()); } // landed: back to the ground, with whatever's new
    else if (blocks.find(b => b.tick)?.tick()) print();
    if (!data.sample) timer = setTimeout(tick, 60050 - Date.now() % 60000);
  };
  document.addEventListener('visibilitychange', tick); tick();
}
start();
})();
