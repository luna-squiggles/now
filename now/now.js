/* The Now page.
   A riso print with thick glass lying on it. The browser lays out real text; a WebGL press then prints the paper and its
   inks once, bends that print through each block of glass, and inks every word on top. It draws again only when something
   changes: the light moves, you pick a day, or new data arrives.
   Name, colours, units and what to show all come from config.json. */
(() => {
'use strict';
const HOME = new URL('.', document.currentScript.src).href;
const $ = s => document.querySelector(s);
const sheet = $('#sheet'), canvas = $('#print'), page = $('#page'), end = $('#end'), root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const ask = new URLSearchParams(location.search), sample = ask.get('sample'); // ?sample, or ?sample=flying
const SOURCE = HOME + (sample === null ? 'data.json' : sample === 'flying' ? 'data/sample-flying.json' : 'data/sample.json');

const config = {
  name: '', title: '', description: '', homeUrl: '/', palette: 1, shine: .4,
  palettes: [{"ink": "#1b1533", "paper": "#f7f5f1", "sky": "#ff8fb0", "sun": "#ffd23d", "land": "#6353dc", "glass": "#ffffff", "wash": [], "cloud": 0, "mark": "land", "stain": 0.95, "body": 0.15, "stains": ["#ff93b4", "#c9dc4f", "#8fd0ee", "#ffa95a", "#bba2f7", "#ffd84a"], "home": 0.4, "pill": "#ffd84a", "map": {"land": ["sun", 1], "route": "land", "port": "sky"}, "peak": {"far": ["sky", 0.35], "face": ["land", 0.45], "shade": ["land", 1]}, "foot": ["sky", "sun"], "tabs": ["sky", "land"]}],
  units: { distance: 'km', temperature: 'C' },
  cubes: ['flight', 'location', 'weather', 'steps', 'countries', 'days', 'flights', 'music', 'films', 'meetings', 'writing', 'code', 'tabs', 'climbed', 'dictated', 'claude'],
  blogHosts: [], // where links to blog posts may go, such as "blog.example.com"
  /* The credits at the foot of the page. Each is shown only while its data is. Open-Meteo's licence needs its links kept. */
  sources: [
    { for: 'weather', what: 'Weather', links: [['Open-Meteo', 'https://open-meteo.com/'], ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/']] },
    { for: 'flights', what: 'Flights', links: [['Flighty', 'https://flighty.com/']] },
    { for: 'map', what: 'Map', links: [['Natural Earth', 'https://www.naturalearthdata.com/'], ['OurAirports', 'https://ourairports.com/data/']] },
    { for: 'climbed', what: 'Mountains', links: [['Wikidata', 'https://www.wikidata.org/']] },
    { for: 'steps', what: 'Steps', links: [['Apple Health', 'https://www.apple.com/health/']] },
    { for: 'music', what: 'Music', links: [['Apple Music', 'https://music.apple.com/']] },
    { for: 'films', what: 'Films', links: [['Letterboxd', 'https://letterboxd.com/']] },
    { for: 'meetings', what: 'Meetings', links: [['Apple Calendar', 'https://support.apple.com/guide/calendar/welcome/mac']] },
    { for: 'granola', what: 'Meeting notes', links: [['Granola', 'https://www.granola.ai/']] }, // only if the data's meetings.sources says so
    { for: 'writing', what: 'Writing', links: [['Substack', 'https://substack.com/']] },
    { for: 'code', what: 'Contributions', links: [['GitHub', 'https://github.com/']] },
    { for: 'dictated', what: 'Dictation', links: [['Wispr Flow', 'https://wisprflow.ai/']] },
    { for: 'claude', what: 'Messages', links: [['Claude Code', 'https://claude.com/claude-code']] },
    { for: 'type', what: 'Type', links: [['Sentient', 'https://www.fontshare.com/fonts/sentient'], ['Familjen Grotesk', 'https://fonts.google.com/specimen/Familjen+Grotesk']] },
  ],
};
let inkset = config.palettes[0];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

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
  blog: { test: h => list(config.blogHosts).includes(h) || (data.sample === true && h === 'blog.example.com') },
  poster: /^a\.ltrbxd\.com$|^image\.tmdb\.org$|^([\w-]+\.)+mzstatic\.com$/,
};
const safe = (u, kind) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.port && HOSTS[kind].test(x.hostname) ? x.href : null; } catch { return null; } };
const linked = (text, href) => { if (!href) return text; const a = el('a', '', text); a.href = href; a.rel = 'noopener noreferrer'; return a; };
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[øØ]/g, 'o').replace(/[łŁ]/g, 'l').replace(/[æÆ]/g, 'ae').replace(/[đĐð]/g, 'd').replace(/ı/g, 'i');

/* The month and the year to date, or only the month while the two are the same: all of January, and any year that's just begun */
const toDate = (ref, month, year, get) => [[`in ${inUTC(ref, { month: 'long' })}`, month], [`in ${ref.slice(0, 4)}`, year]].filter(([, v]) => get(v) !== null).filter(([, v], i, a) => !i || (ref.slice(5, 7) !== '01' && a.some(([, m]) => m !== v && get(m) !== get(v))));

/* ---------- The press: paints the print once, then lays glass and words over it ---------- */
const NOISE = `precision highp float;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
uniform vec2 size; varying vec2 p;
`;
const VERT = `attribute vec2 v; uniform vec4 rect; uniform vec2 size; uniform float up; varying vec2 p;
void main(){ p = rect.xy + v * rect.zw; vec2 c = p / size * 2. - 1.; gl_Position = vec4(c.x, up * c.y, 0., 1.); }`;
/* THE BACKGROUND. Every tint of every ink goes through this one function, so swap it to change the page's texture.
   t is how much ink, 0 to 1; ang is that ink's angle; s is a number of its own. It returns how much lands on the paper here. */
const BACKGROUND = `float screen(float t, float ang, float s){
  vec2 h = turn(p, ang) * (6.2832 / 6.4);
  float dots = clamp(1. - (.5 + .25*(cos(h.x) + cos(h.y)) + (noise(p*.95 + s*3.)-.5)*.18), .04, .96);
  return t > .975 ? 1. : smoothstep(dots - .1, dots + .1, t);
}`;
/* Pass one. Three see-through inks and the dark one, each on its own plate, each a hair out of line */
const PRINT = NOISE + `uniform vec3 paper, k, a, b, c; uniform sampler2D inks, words; uniform float front;
vec2 turn(vec2 p, float a){ return vec2(p.x*cos(a) - p.y*sin(a), p.x*sin(a) + p.y*cos(a)); }
vec2 at(vec2 off, float s){ return (p + off + (vec2(noise(p*.35 + s), noise(p*.35 + s + 40.)) - .5) * 1.1) / size; }
${BACKGROUND}
float ink(float t, float ang, float s){
  if (t < .012) return 0.;
  float uneven = noise(p*.012 + s*2.)*.6 + noise(p*.05 + s)*.4, tooth = noise(p*.62 + s*7. + 100.)*.7 + noise(p*1.5 + s)*.3;
  return screen(t, ang, s) * (1. - smoothstep(.77 - .08*uneven, .86 - .06*uneven, tooth)) * (.86 + .2*uneven + .22*(noise(p*.95 + s*3.)-.5));
}
vec3 over(vec3 x, vec3 i, float d){ return min(x * pow(max(i, .012) / max(paper, .012), vec3(d)), 1.); }
void main(){
  float fibre = noise(vec2(p.x*.09, p.y*.9))*.5 + noise(vec2(p.x*.8, p.y*.13) + 50.)*.5;
  vec3 x = paper * (1. + (noise(p*1.1)-.5)*.06 + (fibre-.5)*.055);
  x *= 1. - smoothstep(.93, .97, noise(p*vec2(.5,.33) + 300.)) * step(.6, noise(p*.05 + 9.)) * .14;
  float speck = noise(p*.9)*.8 + noise(p*.3 + 5.)*.2, wet = front >= 1. ? 1. : step(speck, clamp((front), 0., 1.));
  float A = texture2D(inks, at(vec2(1.4, -.9), 11.)).r, B = texture2D(inks, at(vec2(-1.3, 1.2), 23.)).g, C = texture2D(inks, at(vec2(.9, 1.6), 37.)).b, K = texture2D(words, at(vec2(0.), 51.)).r;
  x = over(x, b, ink(B, 1.309, 23.)*wet); x = over(x, a, ink(A, .262, 11.)*wet); x = over(x, c, ink(C, .785, 37.)*wet);
  x = mix(x, k * (.92 + .16*noise(p*.9)), clamp(ink(K, 0., 51.)*wet, 0., 1.));
  gl_FragColor = vec4(x, 1.);
}`;
const COPY = NOISE + `uniform sampler2D print; void main(){ gl_FragColor = vec4(texture2D(print, p / size).rgb, 1.); }`;
/* Pass two. A thick block of clear glass: light bends through its rounded edge, a little more for blue than for red */
const GLASS = NOISE + `uniform sampler2D print; uniform vec4 box; uniform vec3 tint, paper; uniform float radius, bevel, dpr, body, zoom, stain; uniform vec2 light;
float sd(vec2 q){ vec2 h = abs(q) - box.zw + radius; vec2 m = max(h, 0.); return pow(pow(m.x, 2.5) + pow(m.y, 2.5), .4) + min(max(h.x, h.y), 0.) - radius; }
vec3 see(vec2 s){ return texture2D(print, clamp(s, vec2(0.), size) / size).rgb; }
void main(){
  vec2 q = p - box.xy; float d = sd(q);
  if (d > 1.) discard;
  vec2 g = vec2(sd(q + vec2(.6, 0.)) - sd(q - vec2(.6, 0.)), sd(q + vec2(0., .6)) - sd(q - vec2(0., .6))); vec2 out2 = g / max(length(g), .001);
  float t = clamp(-d / bevel, 0., 1.), e = 1. - t, s = min(pow(e, 1.6) * pow(max(1. - pow(e, 2.6), .0006), 1./2.6 - 1.), 14.), rise = pow(max(1. - pow(e, 2.6), 0.), 1./2.6);
  float ti = atan(s), thick = bevel * (.55 + rise);
  vec2 mid = box.xy + q * zoom; vec3 x;
  float r1 = thick * tan(ti - asin(sin(ti)/1.42)), r2 = thick * tan(ti - asin(sin(ti)/1.52)), r3 = thick * tan(ti - asin(sin(ti)/1.64));
  x.r = see(mid - out2*r1).r; x.g = see(mid - out2*r2).g; x.b = see(mid - out2*r3).b;
  x *= pow(tint, vec3(stain + 1.15*pow(e, 2.2)));                                   // more glass to get through at the edge, so more colour
  float low = smoothstep(-box.w*.35, box.w*.75, q.y); x = mix(x, min(paper*1.03, 1.), body * (.35 + .65*low) * t); // light pools towards the bottom
  vec2 l = normalize(light - box.xy + .01); vec3 n = normalize(vec3(out2 * s, 1.)), L = normalize(vec3(l * 1.1, .8)), L2 = normalize(vec3(-l * 1.1, .55));
  float grain = noise(p*1.35), shine = pow(max(dot(n, normalize(L + vec3(0,0,1))), 0.), 26.) * step(.001, e), back = pow(max(dot(n, normalize(L2 + vec3(0,0,1))), 0.), 46.);
  shine *= smoothstep(.0, .12, e); back *= smoothstep(.0, .12, e);
  float along = dot(out2, l), rim = smoothstep(2.6, .4, abs(d + 1.5));
  x += (shine*.44 + back*.22) * (.72 + .56*grain);                                  // the shine is grainy too
  x = mix(x, vec3(1.), rim * (.32 + .56*pow(abs(along), 1.6)) * (.75 + .4*grain));
  x *= 1. + (grain - .5)*.07; x = mix(x, vec3(1.), step(.985, noise(p*.55 + 70.)) * .4 * t);  // and there are a few bubbles
  gl_FragColor = vec4(x, clamp(.5 - d*dpr, 0., 1.));
}`;
/* Pass three. Every word on the page, inked: worn at the edges, with gaps where the paper shows */
const WORDS = NOISE + `uniform sampler2D words; uniform vec3 k;
void main(){
  vec2 w = vec2(noise(p*.55 + 3.), noise(p*.55 + 43.)) - .5;
  vec4 s = texture2D(words, (p + w*.55) / size), v = texture2D(words, (p + w*.95) / size); float g = noise(p*1.25 + 9.), f = noise(p*2.6 + 31.);
  float small = smoothstep(.3, .66, s.g + (g*.6 + f*.4 - .5) * 1.5 * s.g * (1. - s.g) * 2.), tooth = g*.6 + noise(p*.5 + 80.)*.4;
  small *= 1. - .62*smoothstep(.68, .8, tooth) - .16*f;
  float large = smoothstep(.36, .64, v.b + (g - .5) * 1.1 * v.b * (1. - v.b) * 2.); large *= (1. - .92*smoothstep(.73, .81, noise(p*.62 + 100.)*.7 + noise(p*1.5)*.3)) * (.9 + .1*f);
  gl_FragColor = vec4(k, max(small, large));
}`;
const press = {
  gl: null, light: [0, 0],
  start() {
    if (this.gl) return true;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: true }); if (!gl) return false;
    const vs = gl.createShader(gl.VERTEX_SHADER); gl.shaderSource(vs, VERT); gl.compileShader(vs);
    this.P = {}; for (const [n, src] of Object.entries({ print: PRINT, copy: COPY, glass: GLASS, words: WORDS })) {
      const pr = gl.createProgram(), fs = gl.createShader(gl.FRAGMENT_SHADER); gl.shaderSource(fs, src); gl.compileShader(fs); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.bindAttribLocation(pr, 0, 'v'); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.error(n, gl.getShaderInfoLog(fs)); return false; }
      const u = {}; for (let i = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS); i--;) { const q = gl.getActiveUniform(pr, i).name; u[q] = gl.getUniformLocation(pr, q); } this.P[n] = { pr, u };
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.SCISSOR_TEST); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.T = [0, 1, 2].map(i => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return t; });
    this.F = gl.createFramebuffer(); this.gl = gl; return true;
  },
  use(n, set = {}) { const { gl } = this, { pr, u } = this.P[n]; gl.useProgram(pr);
    for (const [k, v] of Object.entries({ size: [this.W, this.H], print: 2, inks: 0, words: 1, ...set })) if (u[k]) { if (k === 'print' || k === 'inks' || k === 'words') gl.uniform1i(u[k], v); else Array.isArray(v) ? gl[`uniform${v.length}fv`](u[k], v) : gl.uniform1f(u[k], v); }
    return u; },
  quad(u, x, y, w, h) { this.gl.uniform4f(u.rect, x, y, w, h); this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4); },
  clip(r, flip) { const k = this.k, x = Math.max(0, Math.floor(r.x * k)), y = Math.max(0, Math.floor(r.y * k)), x2 = Math.min(this.w, Math.ceil((r.x + r.w) * k)), y2 = Math.min(this.h, Math.ceil((r.y + r.h) * k)); if (x2 <= x || y2 <= y) return false; this.gl.scissor(x, flip ? this.h - y2 : y, x2 - x, y2 - y); return true; },
  size(W, H) {
    const gl = this.gl, max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), 16384);
    this.k = Math.min(devicePixelRatio || 1, 2, max / H, max / W, Math.sqrt(16.5e6 / (W * H))); this.W = W; this.H = H; const w = Math.round(W * this.k), h = Math.round(H * this.k);
    if (this.w !== w || this.h !== h || canvas.width !== w) { this.w = canvas.width = w; this.h = canvas.height = h; gl.activeTexture(gl.TEXTURE2); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, this.F); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.T[2], 0); }
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; gl.viewport(0, 0, w, h);
  },
  plate(i, c) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, c); },
  patch(i, c, r) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + i); gl.texSubImage2D(gl.TEXTURE_2D, 0, Math.round(r.x * this.k), Math.round(r.y * this.k), gl.RGB, gl.UNSIGNED_BYTE, c); },
  print(r, front = 1) { const gl = this.gl, c = inkset; gl.bindFramebuffer(gl.FRAMEBUFFER, this.F); gl.disable(gl.BLEND); if (!this.clip(r)) return; this.quad(this.use('print', { up: 1, front, paper: rgb(c.paper), k: rgb(c.ink), a: rgb(c.sky), b: rgb(c.sun), c: rgb(c.land) }), 0, 0, this.W, this.H); },
  /* Everything inside r again: print, then any glass that touches it, then words */
  show(r, glass) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); if (!this.clip(r, true)) return; gl.disable(gl.BLEND); this.quad(this.use('copy', { up: -1 }), 0, 0, this.W, this.H); gl.enable(gl.BLEND);
    const u = this.use('glass', { up: -1, dpr: this.k, tint: rgb(inkset.glass), paper: rgb(inkset.paper), light: this.light });
    for (const top of [false, true]) { if (top) { this.quad(this.use('words', { up: -1, k: rgb(inkset.ink) }), 0, 0, this.W, this.H); if (!glass.some(g => g.lens)) break; this.use('glass'); }
      for (const g of glass) if (!!g.lens === top && g.w && g.x < r.x + r.w && g.x + g.w > r.x && g.y < r.y + r.h && g.y + g.h > r.y) { if (g.draw) { g.draw(); this.use('glass'); continue; } gl.uniform4f(u.box, g.x + g.w / 2, g.y + g.h / 2, g.w / 2, g.h / 2); gl.uniform1f(u.radius, g.r); gl.uniform1f(u.bevel, g.bevel); gl.uniform1f(u.body, g.body); gl.uniform1f(u.zoom, g.zoom); gl.uniform1f(u.stain, g.lens ? .16 : inkset.stain ?? .16); gl.uniform3fv(u.tint, rgb(g.tint || inkset.glass)); this.quad(u, g.x - 2, g.y - 2, g.w + 4, g.h + 4); } }
  },
};
/* The flight that's in the air right now, or null once it has landed */
function flying() {
  const F = data.flights?.current; if (!F || !config.cubes.includes('flight') || !isTime(F.departedAt) || !isTime(F.arrivesAt)) return null;
  const a = Date.parse(F.departedAt), b = Date.parse(F.arrivesAt), t = nowMs(); if (!(a < b) || t < a || t >= b) return null;
  return { F, done: (t - a) / (b - a), gone: (t - a) / 6e4, left: (b - t) / 6e4 };
}
const code = v => /^[A-Z]{3}$/.test(v) ? v : null;
/* ---------- The years, cleaned up ---------- */
function readYears(raw) {
  const out = {}, codeOK = c => /^[A-Z]{2}$/.test(c);
  for (const y of Object.keys(raw || {}).filter(k => /^20\d\d$/.test(k)).sort()) {
    const r = raw[y]; if (!r) continue;
    const start = Date.UTC(+y, 0, 1), total = (Date.UTC(+y + 1, 0, 1) - start) / DAY, elapsed = Math.max(0, Math.min(total, num(r.daysElapsed) ?? 0));
    const countries = list(r.countries).map(c => ({ code: str(c.countryCode, 2).toUpperCase(), name: str(c.country, 60) || str(c.countryCode, 2), days: num(c.days) ?? 0 })).filter(c => codeOK(c.code) && c.days > 0).sort((a, b) => b.days - a.days);
    const days = Array.from({ length: total }, (_, i) => ({ date: iso(start + i * DAY), ahead: i >= elapsed }));
    for (const t of list(r.timeline)) if (isDay(t.from) && isDay(t.to) && codeOK(t.countryCode)) for (let i = Math.max(0, (at(t.from) - start) / DAY), end = Math.min(elapsed - 1, (at(t.to) - start) / DAY); i <= end; i++) { days[i].code = t.countryCode; days[i].city = str(t.city, 60); }
    out[y] = { days, total, elapsed, countries, known: num(r.daysKnown) ?? days.filter(q => q.code).length, flights: r.flights, centre: r.centre, names: new Map(countries.map(c => [c.code, c.name])) };
  }
  return out;
}
/* ---------- Setting: the browser lays the page out, and the press inks what it finds ---------- */
let W = 0, H = 0, glass = [], years = {}, year = null, paints = [], art = new Map(), base = sheet, live = [];
const SKY = 0, SUN = 1, LAND = 2, INKS = { sky: SKY, sun: SUN, land: LAND };
const markInk = () => INKS[inkset.mark || 'sky']; // the ink that charts and marks are printed in
const boxOf = e => { const a = e.getBoundingClientRect(), b = base.getBoundingClientRect(); return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height }; };
const shows = id => config.cubes.includes(id);
const only1 = (i, t) => `rgb(${[0, 1, 2].map(k => k === i ? Math.round(t * 255) : 0)})`;
/* A plate canvas keeps one ink in each of red, green and blue */
class Plate {
  constructor(r, k) { const c = this.c = document.createElement('canvas'), x = this.x = c.getContext('2d'); c.width = Math.max(1, Math.round(r.w * k)); c.height = Math.max(1, Math.round(r.h * k)); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.scale(c.width / r.w, c.height / r.h); x.translate(-r.x, -r.y); x.globalCompositeOperation = 'lighter'; }
  ink(i, t = 1) { this.x.globalCompositeOperation = 'lighter'; this.x.fillStyle = this.x.strokeStyle = only1(i, t); return this.x; }
  box(i, x, y, w, h, r, t) { const c = this.ink(i, t); c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); c.fill(); }
  disc(i, x, y, r, t) { const c = this.ink(i, t); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  fade(i, y1, y2, stops, w) { const c = this.ink(i), g = c.createLinearGradient(0, y1, 0, y2); for (const [a, t] of stops) g.addColorStop(a, only1(i, t)); c.fillStyle = g; c.fillRect(0, y1, w, y2 - y1); }
  bare(x, y, w, h, r) { const c = this.x; c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
}
/* Words go down where the browser put them: red under the glass, green small, blue big */
function type(p, R) {
  const x = p.x, w = document.createTreeWalker(base === sheet ? page : base, NodeFilter.SHOW_TEXT), o = base.getBoundingClientRect(), r = document.createRange();
  for (let n; n = w.nextNode();) {
    const e = n.parentElement; if (!n.data.trim() || e.closest('.sr,[hidden]')) continue; const b = boxOf(e); if (b.y > R.y + R.h || b.y + b.h < R.y || b.x > R.x + R.w) continue;
    const s = getComputedStyle(e), size = parseFloat(s.fontSize), link = e.closest('a') || e.closest('[aria-pressed=true]:not(.pill)'); x.font = `${s.fontWeight} ${size}px ${s.fontFamily}`; x.fillStyle = e.closest('.under') ? '#f00' : size > 22 ? '#00f' : '#0f0';
    const up = x.measureText('x').fontBoundingBoxAscent;
    const put = (a, z) => { r.setStart(n, a); r.setEnd(n, z); const q = r.getClientRects(); if (!q.length) return; if (q.length > 1 && z - a > 1) { for (let i = a; i < z; i++) put(i, i + 1); return; } x.fillText(n.data.slice(a, z), q[0].left - o.left, q[0].top - o.top + up); if (link) x.fillRect(q[0].left - o.left, q[0].top - o.top + up + size * .17, q[0].width, Math.max(1.5, size * .085)); };
    for (const m of n.data.matchAll(/\S+/g)) put(m.index, m.index + m[0].length);
  }
}
const draw = r => { const a = new Plate(r, press.k), b = new Plate(r, press.k); for (const f of paints) f(a); type(b, r); return [a.c, b.c]; };

/* Every country gets its own ink and its own mark, so they can be told apart without the colours. Home is the quiet one. */
const FACES = [['sky', 'tint'], ['land', 'ring'], ['sun', 'solid'], ['land', 'stripe'], ['sun', 'half'], ['land', 'dots'], ['sun', 'ring'], ['land', 'solid'], ['sun', 'stripe'], ['land', 'half']];
let faceOf = new Map();
function face(p, code, x, y, s, r = s * .27) {
  const n = faceOf.get(code) ?? 0, [k, mark] = FACES[n % 10], i = INKS[k], c = p.x; if (mark === 'tint') return p.box(i, x, y, s, s, r, inkset.home ?? .5); if (mark === 'solid') return p.box(i, x, y, s, s, r, 1);
  if (mark === 'ring') { p.box(i, x, y, s, s, r, 1); return p.bare(x + s * .27, y + s * .27, s * .46, s * .46, s * .14); }
  c.save(); c.beginPath(); c.roundRect(x, y, s, s, r); c.clip(); p.ink(i, 1);
  if (mark === 'stripe') { c.lineWidth = s * .19; c.beginPath(); for (let q = -1; q < 2; q += .36) { c.moveTo(x + q * s, y + s * 1.05); c.lineTo(x + (q + 1.1) * s, y - s * .05); } c.stroke(); }
  else if (mark === 'half') { c.beginPath(); c.moveTo(x + s, y); c.lineTo(x + s, y + s); c.lineTo(x, y + s); c.fill(); }
  else for (const a of [.2, .5, .8]) for (const b of [.2, .5, .8]) { c.beginPath(); c.arc(x + a * s, y + b * s, s * .115, 0, 7); c.fill(); }
  c.restore();
}

/* ---------- First screen ---------- */
const cube = (id, big, ...lines) => el('section', 'cube glass ' + id, el('p', 'big', big), el('div', 'lines', ...lines.filter(Boolean).map(l => el('p', '', l))));
const weatherNow = d => { const T = d.weather; return shows('weather') && num(T?.tempC) !== null && !flying() && d.location && !old(dayOf(d.updatedAt)) && !old(dayOf(d.location.updatedAt)) ? T : null; };
const track = d => { const M = d.music; return shows('music') && str(M?.track, 120) ? { ...M, title: str(M.track, 120), by: str(M.artist, 100), ...(M.nowPlaying === true && !old(dayOf(d.updatedAt)) ? { lead: 'Playing now' } : { lead: `Last played${old(dayOf(M.playedAt)) ? ` on ${niceDay(dayOf(M.playedAt))}` : ''}` }), href: safe(M.url, 'music') } : null; };
const stepsNow = d => { const S = d.steps, n = num(S?.today); return shows('steps') && n !== null ? { n, ref: dayOf(S.asOf) || today() } : null; };
function first(d) {
  const up = flying(), L = shows('location') ? d.location : null, city = str(L?.city, 60), country = str(L?.country, 60), T = weatherNow(d), S = stepsNow(d), M = track(d);
  const hi = config.name ? `Hiya, I'm ${config.name}` : 'Hiya', late = L && isDay(L.updatedAt) && old(L.updatedAt), time = zoneOK(L?.timezone) && !late;
  let say = hi + '.', place = 'Now', cubes = [];
  if (up) { const F = up.F, a = str(F.fromCity, 50) || str(F.from, 4), b = str(F.toCity, 50) || str(F.to, 4); say = `${hi}, and I'm in the air${a && b ? ', going from' : '.'}`; place = a && b ? `${a} to\u00a0${b}` : 'Flying'; }
  else if (city || country) { place = city || country; const where = city && country && country !== city ? the(country) : ''; say = late ? `${hi}. On ${niceDay(L.updatedAt)} I was in` : time ? `${hi}. It's ${clock()}${where ? ` in ${where}` : ''} and I'm in` : `${hi}, and I'm in`; }
  if (up) {
    const F = up.F, who = [str(F.airline, 60), str(F.number, 12)].filter(Boolean).join(' '), what = str(F.aircraft, 60);
    cubes.push(cube('left', span(up.left), 'to go', `${span(up.gone)} flown`)); if (who || num(F.distanceKm)) cubes.push(cube('plane', num(F.distanceKm) ? dist(F.distanceKm) : str(F.number, 12), who, what));
  }
  if (T) cubes.push(cube('sky', `${deg(T.tempC)}°`, str(T.summary, 60), num(T.highC) !== null && num(T.lowC) !== null ? `${deg(T.highC)}° high, ${deg(T.lowC)}° low` : ''));
  const y = today().slice(0, 4), Y = years[y], C = Y?.countries.find(c => c.code === L?.countryCode);
  if (shows('days') && C && !late) cubes.push(cube('here', String(C.days), el('span', '', `${C.days === 1 ? 'day' : 'days'} in ${the(C.name)}`, el('span', 'yr', ` in ${y}`)), !up && isDay(L.since) && L.since.slice(0, 10) <= today() && city ? `In ${city} since ${niceDay(L.since)}` : ''));
  if (S) cubes.push(cube('walked', n0(S.n), S.ref === today() ? (S.n === 1 ? 'step today' : 'steps today') : `steps on ${niceDay(S.ref)}`));
  if (M) { const c = cube(M.title.length > 24 ? 'song long' : 'song', '', M.by), t = c.firstElementChild; t.append(linked(M.title.length > 64 ? M.title.slice(0, 62).replace(/\s+\S*$/, '') + '…' : M.title, M.href)); const w = el('div', 'head', el('p', '', M.lead)); t.replaceWith(w); w.append(t); cubes.push(c); }
  cubes = cubes.slice(0, 4);
  const h1 = el('h1', '', el('span', 'say', say + ' '), el('span', 'place under', place)), e = el('section', 'first', h1); if (d.failed) e.append(el('p', 'now', "The latest isn't loading. Try again in a bit."));
  if (cubes.length) { const c = el('div', 'cubes', ...cubes); c.style.setProperty('--n', cubes.length); c.dataset.n = cubes.length; e.append(c); }
  paints.push(p => sky(p, boxOf(e), T, up));
  return e;
}
/* The sky over the first screen: the sun, with a disc of cloud over it if there's cloud, or the moon if it's night */
function sky(p, b, T, up) {
  const h = b.h, tall = W < h, R = tall ? W * .37 : Math.min(h * .34, W * .22), x = tall ? W * .68 : W * .76, y = tall ? h * .27 : h * .37, c = num(T?.code) ?? 0, night = T?.isDay === false;
  const end = root.clientHeight + 4; for (const [i, stops] of inkset.wash || [['sky', [[0, .05], [.46, .5], [.79, .94], [.92, .97], [.94, .8], [1, 0]]]]) p.fade(INKS[i], 0, end, stops, W);
  if (night) { p.disc(LAND, x, y, R); p.x.globalCompositeOperation = 'multiply'; p.x.fillStyle = '#ff0'; p.x.beginPath(); p.x.arc(x + R * .5, y - R * .28, R * .86, 0, 7); p.x.fill(); return; }
  if (inkset.knock) p.bare(x - R + 1.5, y - R + 1.5, 2 * R - 3, 2 * R - 3, R); p.disc(SUN, x, y, R); const C = inkset.cloud ?? .98; if (C && (up || c > 1)) { const s = c > 3 || up ? 1 : .7; p.disc(LAND, x - R * 1.12, y + R * .42, R * .62 * s, C); if (inkset.lap) { const k = p.x; k.save(); k.beginPath(); k.arc(x, y, R, 0, 7); k.clip(); k.globalCompositeOperation = 'multiply'; k.fillStyle = '#ff0'; k.beginPath(); k.arc(x - R * 1.12, y + R * .42, R * .62 * s + 1, 0, 7); k.fill(); p.disc(LAND, x - R * 1.12, y + R * .42, R * .62 * s, inkset.lap); k.restore(); } if (c > 49) p.disc(LAND, x - R * 1.9, y + R * .62, R * .36, C * .5); }
}

/* ---------- THE YEAR: every stay is a drop of glass, and stays in the same country melt together. ----------
   TO PUT IT IN THE PAGE
   1. Put this in place of the YEAR block in now.js, everything from its "THE YEAR" comment down to "The switch between years".
      Add year.css to the end of now.css, and take out the old rules for .cal, .which and .lands.
   2. Two hooks. In press.show, first thing inside the braces of the loop over `glass`:
        if (g.draw) { g.draw(); continue; }
      In flat(), just before the line that draws lenses:
        for (const g of glass) g.flat?.(x, k);
   3. YEAR.glass() has to be pushed onto `glass` after the page hands out its stains, as layout() does now, and YEAR.set() has to run before the page is measured.
   WHAT THE PAGE CALLS
     make() returns the section, or null. Call it after emptying `paints`.    set() places the drops.    glass() returns its one sheet of glass.
     forget() drops the chosen country. When the year changes: set `year`, then YEAR.forget(), then remake(). That's what turnTo() already does.
   WHAT IT USES FROM THE PAGE
     data, years, year, W, press, inkset, paints, glass, page, calm, NOISE, VERT, el, many, the, list, str, inUTC, isDay, boxOf, rgb, again, flat, switcher, shows.
     It adds one program to press.P, called pools, and uses texture units 3, 4 and 5.
   SETTINGS
     Colours come from the palette. With `stains` there's one glass colour for each country; without, pale and dark tones of `sky` and `sun` cut with patterns.
     `stain` is how strong the colour is. The light is press.light, so the page's own REACH and settling time set how much it moves; there's no other movement.
     MOST is how long a stay can get before the drop buds another one. */
const YEAR = (() => {
  const CLEAR = [.9, .94, .97], NONE = 255, MOST = 45; // a stay longer than MOST days starts another drop when the month turns
  let stage = null, groups = [], drops = [], pick = null, G = null, mixed = 1, swept = 1, came = false, moving = 0; const kept = new Map();
  const { hypot, sqrt, abs, min, max, cos, sin, PI, exp } = Math, clamp = (v, a, b) => max(a, min(b, v)), small = () => W < 620;

  /* Days at sea are known, but in no country: in the timeline they have a place and no country code */
  const SEA = '~', seaDays = () => { const out = new Set(); for (const t of list(data.years?.[year]?.timeline)) if (!t.countryCode && str(t.city, 60) && isDay(t.from) && isDay(t.to)) for (const d of years[year].days) if (!d.ahead && !d.code && d.date >= t.from && d.date <= t.to) out.add(d.date); return out; };
  /* ---------- Reading the year: one drop for each stay ---------- */
  function read(Y) {
    const out = [], sea = seaDays(); let l = null;
    for (let i = 0; i < Y.elapsed; i++) { const d = Y.days[i], c = d.code || (sea.has(d.date) ? SEA : null), turns = d.date.slice(8) === '01'; if (!l || l.code !== c || (turns && i - l.a >= MOST)) out.push(l = { code: c, a: i, b: i, cities: [], after: l && l.code === c ? l : null }); l.b = i + 1; if (d.code && d.city && !l.cities.includes(d.city)) l.cities.push(d.city); }
    const known = new Set(out.map(s => s.code)); for (const c of Y.countries) if (!known.has(c.code)) out.push({ code: c.code, a: null, days: c.days, cities: [], after: null }); // no dates for it, so just its days
    return out;
  }
  const said = new Map(), dayName = (i, m) => { const d = years[year].days[i].date, k = m + d; let t = said.get(k); if (!t) said.set(k, t = inUTC(d, { day: 'numeric', month: m })); return t; }, monthOf = i => years[year].days[i].date.slice(5, 7);
  const dates = (s, end = s.b, m = 'short') => s.a === null ? '' : end - s.a <= 1 ? dayName(s.a, m) : `${monthOf(s.a) === monthOf(end - 1) ? +years[year].days[s.a].date.slice(8) : dayName(s.a, m)} to ${dayName(end - 1, m)}`;
  const listed = a => a.length < 2 ? a[0] || '' : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
  /* Countries keep their colour: it's set by the order I first went to them, over every year */
  function order() { const seen = new Map(); for (const y of Object.values(years)) { for (const d of y.days) if (d.code && !seen.has(d.code)) seen.set(d.code, seen.size); for (const c of y.countries) if (!seen.has(c.code)) seen.set(c.code, seen.size); } return seen; }

  /* ---------- The page part ---------- */
  function make() {
    stage = null; drops = []; if (!year || !shows('countries')) return null;
    const Y = years[year], C = Y.countries, e = el('section', 'year'), stays = read(Y);
    const head = C.length || Y.elapsed ? "Where I've been" : `${year}, with no days filled in yet`;
    e.append(el('div', 'top', el('h2', '', head), switcher())); if (!Y.elapsed && !C.length) return e;
    const nth = order(); groups = C.map(c => ({ ...c, nth: nth.get(c.code) })); for (const [code, name] of [[SEA, 'At sea'], [null, 'Not sure where']]) { const n = stays.reduce((n, s) => n + (s.code === code ? s.b - s.a : 0), 0); if (n) groups.push({ code, name, days: n, nth: -1 }); }
    stage = el('div', 'pools');
    groups.forEach((g, i) => { g.i = i; g.all = stays.filter(s => s.code === g.code); const b = g.el = el('button', 'pool'); b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', 'false'); b.setAttribute('aria-label', `${g.name}, ${many(g.days, 'day')}${g.all[0]?.a !== null && g.all.length ? ': ' + g.all.map(s => dates(s, s.b, 'long') + (s.cities.length ? ` in ${listed(s.cities)}` : '')).join('; ') : ''}`); b.onclick = () => choose(pick === g ? null : g); stage.append(b); });
    /* Which drop is under the pointer is worked out from the drops themselves, as browsers disagree about presses on parts that stick out of a button */
    const under_ = ev => { const o = stage.getBoundingClientRect(), x = ev.clientX - o.left, y = ev.clientY - o.top; let best = 1, who = null; for (const d of drops) { const v = hypot(x - d.x, y - d.y) / max(d.r * sqrt(G.st), 24); if (v < best) { best = v; who = d.g; } } return who; };
    stage.addEventListener('click', ev => { if (ev.target.closest('.pool')) return; ev.stopPropagation(); const g = under_(ev); choose(g === pick ? null : g); }); stage.addEventListener('pointermove', ev => { stage.style.cursor = ev.pointerType === 'mouse' && under_(ev) ? 'pointer' : ''; });
    paints.push(paint); e.append(stage); return e;
  }
  addEventListener('click', e => { if (stage && pick && !e.target.closest?.('.pool')) choose(null); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && stage && pick) choose(null); });
  /* Choosing a country leaves the others clear, and says which cities instead of when */
  function choose(g) {
    if (!stage || pick === g) return; pick = g; for (const q of groups) q.el.setAttribute('aria-checked', q === g); write(); colour(); if (!press.gl) return flat();
    mixed = calm.matches ? 1 : 0; again([stage]); if (mixed) return; turn(420, f => { mixed = f * f * (3 - 2 * f); });
  }
  function turn(long, set) { cancelAnimationFrame(moving); let t0 = 0; const go = t => { t0 ||= t; const f = min(1, (t - t0) / long); set(f); if (G && press.gl) press.show({ x: G.x, y: G.y, w: G.w, h: G.h }, glass); if (f < 1) moving = requestAnimationFrame(go); }; moving = requestAnimationFrame(go); }

  /* ---------- What each drop says, and whether that fits inside it ---------- */
  const pen = document.createElement('canvas').getContext('2d'), widths = new Map();
  const wide = (t, f) => { const k = f + t; let v = widths.get(k); if (v === undefined) { pen.font = f; widths.set(k, v = pen.measureText(t).width); } return v; };
  const word = () => small() ? 16 : 17, sans = () => `600 ${word()}px "Familjen Grotesk"`, serif = s => `500 ${s}px Sentient`;
  const halves = t => { const q = t.split(' to '); if (q.length > 1) return [q[0] + ' to', q[1]]; const s = t.split(' '), n = Math.ceil(s.length / 2); return s.length > 1 ? [s.slice(0, n).join(' '), s.slice(n).join(' ')] : [t]; };
  function fits(rows, r) { const H = rows.reduce((s, q) => s + q.h, 0); let y = -H / 2; for (const q of rows) { const far = max(abs(y + q.h * .12), abs(y + q.h * .88)); if (far >= r || q.w / 2 > sqrt(r * r - far * far) - (q.w > 60 ? 8 : 5)) return null; y += q.h; } return rows; }
  /* Rows inside the drop, and rows that have to go beside it */
  function dress(d, r, main, when, days) {
    const lh = word() * 1.24, T = (t, f = sans(), h = lh, c = 'w') => ({ t, w: wide(t, f), h, c }), out = rows => rows.length ? { rows, w: max(...rows.map(q => q.w)) + 4, h: rows.length * lh } : null;
    if (!main) { if (!when) return { in: [], out: null }; const a = fits([T(when)], r) || fits(halves(when).map(t => T(t)), r + 8) || (when.includes(' to ') && fits([when.split(' to ')[0], 'to', when.split(' to ')[1]].map(t => T(t, sans(), word() * 1.08)), r + 8)); return a ? { in: a, out: null } : { in: [], out: out([T(when)]) }; }
    const N = String(days), names = [d.g.name], num_ = s => ({ t: N, w: wide(N, serif(s)), h: s * .8, c: 'n', s }), gap = { t: '', w: 0, h: lh * .45, c: '' }, D = when ? [T(when)] : [];
    for (const s of small() ? [148, 74, 44] : [260, 148, 104, 74]) { const big = s > 100 && !small(), n = T(d.g.name, big ? serif(30) : sans(), big ? 42 : lh, big ? 'b' : 'w'), air = { ...gap, h: s * .13 }; if (s > r * 1.1) continue; const many_ = d.g.live > 1 && D.length ? [gap] : []; const a = fits([num_(s), air, n, ...many_, ...D], r - (s > 100 ? 13 : 6)) || (s < 100 && d.g.name.includes(' ') && fits([num_(s), air, ...halves(d.g.name).map(t => T(t)), ...D], r)); if (a) return { in: a, out: null }; }
    if (small() && d.g.live > 1 && D.length) for (const s of [44, 38, 34]) for (const nm of [[d.g.name], halves(d.g.name)]) for (const dd of [[when], halves(when)]) { const a = fits([num_(s), { ...gap, h: s * .1 }, ...[...nm, ...dd].map(t => T(t, sans(), word() * 1.12))], r + 3); if (a) return { in: a, out: null }; }
    if (d.g.live > 1 && D.length) for (const s of [74, 44, 30]) for (const nm of [[d.g.name], halves(d.g.name)]) { const a = fits([num_(s), { ...gap, h: s * .13 }, ...nm.map(t => T(t))], r); if (a) return { in: a, out: out(D) }; }
    const s = [74, 44, 30, word()].find(s => fits([num_(s)], r + (s < 20 ? 5 : s < 31 ? 1 : -8))) || word(); const max_ = small() ? 104 : 190; const nm = names.flatMap(t => wide(t, sans()) > max_ ? halves(t) : [t]).map(t => T(t)); return { in: [num_(s)], out: out([...nm, ...D]) };
  }

  /* ---------- Finding a place for everything ----------
     The year is played through from its first day, and every day starts from where the day before left off.
     So a drop grows and makes a little room for others, but it's never dealt out somewhere new. */
  const radius = (s, r, dx, dy) => { if (s === 1) return r; const a = r * sqrt(s), b = r / sqrt(s), l = hypot(dx, dy); return l < 1e-6 ? b : a * b / hypot(b * dx / l, a * dy / l); };
  function settle(w, base, spare) {
    const Y = years[year], phone = small(), flatter = min(1, base / w) ** 2.2, steep = phone ? .55 : 1, gap = phone ? 9 : 15, nodes = [], R0 = phone ? 11 : 14, live = groups.map(() => ({ days: 0, main: null, n: 0 })); let c = 1, st = 1, undated = drops.filter(d => d.a === null);
    const end = max(Y.elapsed, 1), rect = (d, way = d.way) => { const o = d.say.out; if (!o) return null; const a = d.r * sqrt(st), b = d.r / sqrt(st); return way === 'f' ? { x: d.x + d.off[0] - o.w / 2, y: d.y + d.off[1] - o.h / 2, w: o.w, h: o.h } : way === 'l' ? { x: d.x - a - o.w - 5, y: d.y - o.h / 2, w: o.w, h: o.h } : way === 'r' ? { x: d.x + a + 5, y: d.y - o.h / 2, w: o.w, h: o.h } : { x: d.x - o.w / 2, y: way === 'u' ? d.y - b - o.h - 3 : d.y + b + 3, w: o.w, h: o.h }; };
    const clash = (d, x, y) => { let s = 0; for (const o of nodes) if (o !== d) { const dx = x - o.x, dy = y - o.y, l = hypot(dx, dy), q = radius(st, d.r, dx, dy) + radius(st, o.r, dx, dy) + (o.g === d.g ? -.2 * min(d.r, o.r) : gap); s += max(0, q - l); if (o.R) { const px = clamp(x, o.R.x, o.R.x + o.R.w), py = clamp(y, o.R.y, o.R.y + o.R.h); s += max(0, d.r + 5 - hypot(x - px, y - py)); } } return s + max(0, abs(x) + d.r - w / 2) * 2; };
    const heart = g => { let x = 0, y = 0, m = 0; for (const o of nodes) if (o.g === g) { const v = o.r * o.r; x += o.x * v; y += o.y * v; m += v; } return m ? [x / m, y / m] : [0, 0]; }, away = (g, x, y, k) => { const [a, b] = heart(g); return hypot(x - a, (y - b) * k); };
    function born(d) {
      d.r = max(R0, c * sqrt(d.days)); d.way = 'd'; const kin = d.after ? [d.after] : nodes.filter(o => o.g === d.g); let best = [1e9, 0, 0, null];
      if (kin.length) for (const o of kin) for (let i = 0; i < 32; i++) { const a = i / 32 * 2 * PI + .3, l = (radius(st, o.r, cos(a), sin(a)) + radius(st, d.r, cos(a), sin(a))) * .86, x = o.x + cos(a) * l, y = o.y + sin(a) * l, s = clash(d, x, y) + hypot(x * flatter, y) * .06 + away(d.g, x, y, phone ? 1 : 1.7) * .35; if (s < best[0]) best = [s, x, y, o]; }
      else if (nodes.length) { let low = 1e9, high = -1e9; for (const o of nodes) { low = min(low, o.y - o.r); high = max(high, o.y + o.r); } for (let y = low - 60; y < high + 60; y += 16) for (let x = -w / 2 + 20; x < w / 2 - 20; x += 16) { const s = clash(d, x, y) * 4 + hypot(x * flatter, y) * .35; if (s < best[0]) best = [s, x, y, null]; } }
      else best = [0, 0, 0, null]; [, d.x, d.y, d.to] = best; if (d.to) { const dx = d.x - d.to.x, dy = d.y - d.to.y; d.way = abs(dx) > abs(dy) * 1.2 ? (dx > 0 ? 'r' : 'l') : dy > 0 ? 'd' : 'u'; } nodes.push(d);
    }
    function size(e) {
      const total = nodes.reduce((s, d) => s + d.days, 0) || 1; st = phone ? 1 : 1 + .62 * exp(-(e - 1) / 45) * min(1, (total - 1) / 5); if (st < 1.012) st = 1; const most = max(...nodes.map(d => d.days), 1), share = (phone ? .4 : .39) - .18 * exp(-(total - 1) / 7);
      c = min(sqrt(share * w * base / PI / total), .455 * base * sqrt(st) / sqrt(most), .47 * w / sqrt(st) / sqrt(most)) * spare;
      for (const g of live) g.n = 0; for (const d of nodes) { d.r = max(R0, c * sqrt(d.days)); const g = live[d.g.i]; g.n++; if (!g.main || d.days > g.main.days * 1.15) g.main = d; }
      for (const d of nodes) { const g = live[d.g.i]; d.g.live = g.n; const m = g.main === d, when = dates(d, d.a + d.days), k = [d.r | 0, m, g.n > 1, m ? g.days : '', when].join(); if (d.key !== k) { d.key = k; d.say = dress(d, d.r, m, when, e >= end ? d.g.days : g.days); d.main = m; } }
    }
    const inner = d => { const q = d.say.in; if (!q.length) return null; const w = max(...q.map(r => r.w)), h = q.reduce((s, r) => s + r.h, 0); return { x: d.x - w / 2, y: d.y - h / 2, w, h }; }, over = (a, b) => max(0, min(min(a.x + a.w, b.x + b.w) - max(a.x, b.x) + 6, min(a.y + a.h, b.y + b.h) - max(a.y, b.y) + 2));
    /* A label moves to another side of its drop only if something has really come to be in its way */
    const blocked = (d, way) => { const R = rect(d, way); let s = max(0, -w / 2 - R.x, R.x + R.w - w / 2) * 3; for (const o of nodes) { if (o === d) continue; const px = clamp(o.x, R.x, R.x + R.w), py = clamp(o.y, R.y, R.y + R.h); s += max(0, radius(st, o.r, o.x - px, o.y - py) + 3 - hypot(o.x - px, o.y - py)) * (o.g === d.g ? .3 : 1); if (o.g === d.g) { const I = inner(o); if (I) s += over(R, I) * 2; } if (o.R) s += max(0, min(min(R.x + R.w, o.R.x + o.R.w) - max(R.x, o.R.x), min(R.y + R.h, o.R.y + o.R.h) - max(R.y, o.R.y))); } return s; };
    function turnLabels() { for (const d of nodes) if (d.say?.out) { const now = blocked(d, d.way); if (now < 12) continue; let best = now - 12; for (const k of 'durl') { const v = blocked(d, k); if (v < best) { best = v; d.way = k; } } } }
    function ease(times, pull) {
      for (let t = 0; t < times; t++) {
        if (pull) for (const g of groups) if (g.live > 2) { const [x, y] = heart(g); for (const d of nodes) if (d.g === g) { d.x += (x - d.x) * (phone ? .02 : .012); d.y += (y - d.y) * (phone ? .02 : .034); } }
        for (const d of nodes) { if (!d.to) { d.x -= d.x * pull * flatter; d.y -= d.y * pull * steep; } d.m = 1 / (d.r * d.r + 60); }
        for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) { const a = nodes[i], b = nodes[j]; const tied = a.to === b || b.to === a, reach = (a.r + b.r) * 1.3 + gap; let dx = b.x - a.x, dy = b.y - a.y; if (!tied && (abs(dx) > reach || abs(dy) > reach)) continue; let l = hypot(dx, dy); if (l < .01) { dx = .01 * (j - i); dy = .01; l = hypot(dx, dy); } const sum = radius(st, a.r, dx, dy) + radius(st, b.r, dx, dy), kin = a.g === b.g; let q = 0; if (tied) q = (sum * .86 - l) * .5; else if (kin) q = max(0, sum * .88 - l) * .5; else q = max(0, sum + gap - l) * .6; if (q) { const k = q / l / (a.m + b.m); a.x -= dx * k * a.m; a.y -= dy * k * a.m; b.x += dx * k * b.m; b.y += dy * k * b.m; } }
        for (const d of nodes) d.R = rect(d);
        for (let i = 0; i < nodes.length; i++) { const a = nodes[i], R = a.R; if (!R) continue; for (let j = 0; j < nodes.length; j++) { if (i === j) continue; const b = nodes[j]; if (abs(b.y - R.y) > 400 || a.g === b.g) continue; const px = clamp(b.x, R.x, R.x + R.w), py = clamp(b.y, R.y, R.y + R.h); let dx = b.x - px, dy = b.y - py, l = hypot(dx, dy); const rr = radius(st, b.r, dx, dy) + 5; if (l < rr) { if (l < .5) { dx = b.x - R.x - R.w / 2; dy = (b.y - R.y - R.h / 2) * 2 + .1; l = hypot(dx, dy); } const q = (rr - min(l, rr)) * .5 + .2, k = q / l / (a.m + b.m); a.x -= dx * k * a.m; a.y -= dy * k * a.m; b.x += dx * k * b.m; b.y += dy * k * b.m; }
          if (b.R && j > i) { const S = b.R, ox = min(R.x + R.w, S.x + S.w) - max(R.x, S.x) + 9, oy = min(R.y + R.h, S.y + S.h) - max(R.y, S.y) + 2; if (ox > 0 && oy > 0) { const k = .5 / (a.m + b.m); if (ox < oy * 1.4) { const s = R.x + R.w / 2 < S.x + S.w / 2 ? 1 : -1; a.x -= s * ox * k * a.m; b.x += s * ox * k * b.m; } else { const s = R.y + R.h / 2 < S.y + S.h / 2 ? 1 : -1; a.y -= s * oy * k * a.m; b.y += s * oy * k * b.m; } } } } }
        for (const d of nodes) { const a = d.r * sqrt(st) + 4, R = d.R = rect(d); let l = d.x - a, r = d.x + a; if (R) { l = min(l, R.x); r = max(r, R.x + R.w); } if (l < -w / 2) d.x += -w / 2 - l; else if (r > w / 2) d.x -= r - w / 2; }
      }
    }
    /* If something's still wedged in, it goes to the nearest place with room for it and its label */
    function hop(most) {
      const cost = (d, x, y, way, cap = 1e9) => { const px = d.x, py = d.y; d.x = x; d.y = y; const R = rect(d, way); let s = max(0, abs(x) + d.r * sqrt(st) + 3 - w / 2); if (R) s += max(0, -w / 2 - R.x, R.x + R.w - w / 2) * 4; if (R && way === 'f') { const I = inner(d); if (I) s += over(R, I) * 3; } for (const o of nodes) { if (s > cap) break; if (o === d) continue; const dx = x - o.x, dy = y - o.y, kin = o.g === d.g; if (abs(dx) > 330 + d.r + o.r || abs(dy) > 150 + d.r + o.r) continue; if (!kin) s += max(0, radius(st, d.r, dx, dy) + radius(st, o.r, dx, dy) + gap * .7 - hypot(dx, dy)); const to = (Q, o) => { if (kin) { const I = inner(o); return I ? over(Q, I) * 2 : 0; } const px = clamp(o.x, Q.x, Q.x + Q.w), py = clamp(o.y, Q.y, Q.y + Q.h); return max(0, radius(st, o.r, o.x - px, o.y - py) + 3 - hypot(o.x - px, o.y - py)); }; if (R) s += to(R, o); if (o.R) { s += to(o.R, d); if (R) s += max(0, min(min(R.x + R.w, o.R.x + o.R.w) - max(R.x, o.R.x) + 6, min(R.y + R.h, o.R.y + o.R.h) - max(R.y, o.R.y))); } } d.x = px; d.y = py; return s; };
      for (const d of nodes) d.R = rect(d); for (const d of [...nodes].sort((a, b) => a.r - b.r)) { let now = cost(d, d.x, d.y, d.way); if (now < most) continue; for (const k of 'durl') { const v = d.say.out ? cost(d, d.x, d.y, k) : now; if (v < now) { now = v; d.way = k; } } d.R = rect(d); if (now < most) continue;
        if (live[d.g.i].n > 1) { if (most < 2 && d.say.out) { const was = [d.way, d.off], o = d.say.out; let good = null; for (let q = 0; q < 70; q += 5) for (let i = 0; i < 40; i++) { const a = i / 40 * 2 * PI, x = cos(a), y = sin(a), t = min(abs(x) < .01 ? 1e9 : o.w / 2 / abs(x), abs(y) < .01 ? 1e9 : o.h / 2 / abs(y)); d.off = [clamp(x * (d.r + 4 + q + t), o.w / 2 - w / 2 - d.x, w / 2 - o.w / 2 - d.x), y * (d.r + 4 + q + t)]; const v = cost(d, d.x, d.y, 'f', now) + q * .12; if (v < now) { now = v; good = d.off; } } if (good) { d.way = 'f'; d.off = good; } else [d.way, d.off] = was; d.R = rect(d); } continue; }
        find: for (let q = 6; q < 900; q += q < 60 ? 6 : 12) for (let i = 0, n = max(8, min(48, q / 4 | 0)); i < n; i++) for (const k of d.say.out ? 'durl' : [d.way]) { const x = d.x + cos(i / n * 2 * PI) * q, y = d.y + sin(i / n * 2 * PI) * q; if (cost(d, x, y, k, .5) < .5) { d.x = x; d.y = y; d.way = k; d.R = rect(d); break find; } } }
    }
    for (let e = 1; e <= Y.elapsed; e++) { const d = drops.find(q => q.a !== null && e - 1 >= q.a && e - 1 < q.b); if (!d) continue; d.days = e - d.a; live[d.g.i].days++; if (d.days === 1) { size(e); born(d); } size(e); turnLabels(); ease(6, .02); hop(9); }
    for (const d of undated) { live[d.g.i].days = d.days; size(end); born(d); size(end); ease(30, .012); }
    turnLabels(); ease(160, .004); ease(120, 0); hop(.6); hop(.6); hop(.6); for (const d of nodes) d.R = rect(d);
    let worst = 0; for (const a of nodes) for (const b of nodes) { if (a === b) continue; const dx = b.x - a.x, dy = b.y - a.y; if (a.g !== b.g) worst = max(worst, radius(st, a.r, dx, dy) + radius(st, b.r, dx, dy) + 6 - hypot(dx, dy)); if (a.R && a.g !== b.g) { const px = clamp(b.x, a.R.x, a.R.x + a.R.w), py = clamp(b.y, a.R.y, a.R.y + a.R.h); worst = max(worst, radius(st, b.r, b.x - px, b.y - py) + 1 - hypot(b.x - px, b.y - py)); if (b.R) worst = max(worst, min(min(a.R.x + a.R.w, b.R.x + b.R.w) - max(a.R.x, b.R.x) + 5, min(a.R.y + a.R.h, b.R.y + b.R.h) - max(a.R.y, b.R.y))); } }
    let u = 1e9, v = -1e9, lo = 1e9, hi = -1e9; for (const d of nodes) { const b = d.r / sqrt(st), a = d.r * sqrt(st); lo = min(lo, d.x - a, d.R ? d.R.x : 1e9); hi = max(hi, d.x + a, d.R ? d.R.x + d.R.w : -1e9); u = min(u, d.y - b, d.R ? d.R.y : 1e9); v = max(v, d.y + b, d.R ? d.R.y + d.R.h : -1e9); }
    return { worst, st, c, nodes, side: (lo + hi) / 2, mid: (u + v) / 2, tall: v - u };
  }

  function set() {
    if (!stage) return; const Y = years[year], w = stage.clientWidth, base = small() ? clamp(innerHeight - 250, 440, 600) : clamp(innerHeight - 190, 500, 700); drops = groups.flatMap(g => g.all.map(s => ({ ...s, s, g }))).sort((a, b) => (a.a ?? 999) - (b.a ?? 999)); for (const d of drops) d.after = d.after ? drops.find(q => q.s === d.after) : null;
    /* Played through once for each size of window, and kept */
    const key = [year, w, base, Y.elapsed, Y.known, drops.length].join(), had = kept.get(key); let P; if (had?.years === years) { P = had.P; drops = P.nodes; for (const d of drops) d.g = groups[d.g.i]; } else { const room = small() ? 1e9 : max(560, innerHeight - 120); for (let i = 0, k = 1; i < 3; i++) { P = settle(w, base, k); if (P.tall < room || i === 2) break; k *= min(.94, sqrt(room / P.tall) * .97); for (const d of drops) Object.assign(d, { key: null, say: null, to: null, R: null, days: d.a === null ? d.s.days : 0 }); } P.nodes.forEach(d => { d.x -= P.side; d.y -= P.mid; if (d.R) { d.R.x -= P.side; d.R.y -= P.mid; } d.x0 = d.x; d.y0 = d.y; d.R0 = d.R && { ...d.R }; }); kept.set(key, { P, years }); }
    const h = max(P.tall + 12, small() ? 300 : 420); stage.style.height = h + 'px'; G = { st: P.st, c: P.c, worst: P.worst, w0: w, h0: h }; for (const d of drops) { d.x = d.x0 + w / 2; d.y = d.y0 + h / 2; d.R = d.R0 && { ...d.R0, x: d.R0.x + w / 2, y: d.R0.y + h / 2 }; } write();
  }
  /* The words. When a country is chosen its cities take the place of its dates */
  function write() {
    for (const e of stage.querySelectorAll('span')) e.remove();
    for (const g of groups) { const D = drops.filter(d => d.g === g), k = sqrt(G.st), x = min(...D.map(d => d.x - d.r * k)), y = min(...D.map(d => d.y - d.r)), b = g.box = [x, y, max(...D.map(d => d.x + d.r * k)) - x, max(...D.map(d => d.y + d.r)) - y]; g.el.style.cssText = `left:${x}px;top:${y}px;width:${b[2]}px;height:${b[3]}px`; }
    for (const d of drops) { const at = pick === d.g && d.cities.length, when = dates(d, d.a + d.days), put = (q, x, y) => { let t = q.t; if (!t) return; const e = el('span', q.c, t); e.style.left = x - d.g.box[0] + 'px'; e.style.top = y - d.g.box[1] + 'px'; if (q.s) e.style.fontSize = q.s + 'px'; d.g.el.append(e); return e; };
      const swap = rows => { if (!at) return rows; const isDate = q => q.c === 'w' && when && (q.t === when || halves(when).includes(q.t) || [...when.split(' to '), 'to'].includes(q.t)), i = rows.findIndex(isDate); if (i < 0) return rows; const n = rows.filter(isDate).length, room = d.say.out ? 1e3 : max(...rows.filter(isDate).map(q => q.w), 1.6 * d.r), can = t => wide(t, sans()) <= room, t = listed(d.cities), H = halves(t), new_ = can(t) ? [t] : n > 1 && H.every(can) ? H : can(d.cities[0]) && d.cities.length < 2 ? [d.cities[0]] : can(many(d.cities.length, 'city', 'cities')) && d.cities.length > 1 ? [many(d.cities.length, 'city', 'cities')] : null; if (!new_) return rows; const o = rows.filter(q => !isDate(q)); o.splice(i, 0, ...new_.map(t => ({ ...rows[i], t, w: wide(t, sans()) }))); return o; };
      const I = swap(d.say.in); let y = d.y - I.reduce((s, q) => s + q.h, 0) / 2; for (const q of I) { put(q, d.x, y + q.h / 2); y += q.h; }
      if (d.say.out) { const O = swap(d.say.out.rows); O.forEach((q, i) => { const e = put(q, d.way === 'r' ? d.R.x : d.way === 'l' ? d.R.x + d.R.w : d.R.x + d.R.w / 2, d.R.y + (i + .5) * d.say.out.h / O.length); if (e && d.way === 'r') e.style.transform = 'translate(0,-50%)'; if (e && d.way === 'l') e.style.transform = 'translate(-100%,-50%)'; }); } }
  }

  /* ---------- The glass: one sheet of distances, below zero inside a drop ---------- */
  const smooth = (a, b, k) => { const m = max(0, 1 - abs(a - b) / k); return min(a, b) - m * m * k / 4; };
  function melt() {
    const pad = 8, cw = Math.ceil(G.w0) + 2 * pad, ch = Math.ceil(G.h0) + 2 * pad, n = cw * ch, k = small() ? 18 : 32, d = new Float32Array(n).fill(100), who = new Uint8Array(n).fill(NONE), deep = new Uint8Array(n), st = G.st, sx = sqrt(st), t = new Float32Array(n);
    for (const g of groups) { const mine = drops.filter(q => q.g === g); let bx = cw, by = ch, ex = 0, ey = 0;
      const lay = (x0, y0, x1, y1, f, k) => { x0 = max(0, Math.floor(x0)); y0 = max(0, Math.floor(y0)); x1 = min(cw, Math.ceil(x1)); y1 = min(ch, Math.ceil(y1)); bx = min(bx, x0); by = min(by, y0); ex = max(ex, x1); ey = max(ey, y1); for (let y = y0; y < y1; y++) for (let x = x0, i = y * cw + x0; x < x1; x++, i++) { const v = f(x - pad, y - pad); t[i] = smooth(t[i], v, k); } };
      t.fill(100); const far = 46;
      for (const q of mine) { const a = q.r * sx, b = q.r / sx, m = q.days, one = q.r / sqrt(m) * 1.08, body = m === 1 ? 1 : clamp(1.32 - one / (small() ? 72 : 115), .55, .985), A = a * body, B = b * body;
        // each day is a bulge while there are few of them, and they smooth out as there get to be more
        if (m > 1 && body < .985) { let mx = 0, my = 0; const P = Array.from({ length: m }, (_, i) => { const f = sqrt((i + .5) / m), an = i * 2.39996 + .5; return [cos(an) * f * (a - one * .86), sin(an) * f * (b - one * .86)]; }); for (const p of P) { mx += p[0] / m; my += p[1] / m; } for (const p of P) { const X = q.x + p[0] - mx, Y = q.y + p[1] - my; lay(X - one - far, Y - one - far, X + one + far, Y + one + far, (x, y) => hypot(x - X, y - Y) - one, k); } }
        const flat_ = abs(A - B) < 1; lay(q.x - a - far, q.y - b - far, q.x + a + far, q.y + b + far, flat_ ? (x, y) => hypot(x - q.x, y - q.y) - A : (x, y) => { const X = x - q.x, Y = y - q.y, u = hypot(X / A, Y / B), v = hypot(X / A / A, Y / B / B); return v < 1e-6 ? -min(A, B) : u * (u - 1) / v; }, k); }
      const bev = q => clamp(q.r * .62, 9, small() ? 26 : 44); for (let y = by; y < ey; y++) for (let x = bx, i = y * cw + bx; x < ex; x++, i++) if (t[i] < d[i]) { d[i] = t[i]; who[i] = g.i; let s = 0, sum = 0; if (mine.length > 1) { for (const q of mine) { const v = 1 / (1 + max(0, hypot(x - pad - q.x, y - pad - q.y) - q.r * .6)) ** 2; s += v; sum += v * bev(q); } deep[i] = sum / s * 4; } else deep[i] = bev(mine[0]) * 4; } }
    const bytes = new Uint8Array(n * 4); for (let j = 0, i = 0; j < ch; j++) for (let q = 0; q < cw; q++, i++) { const gx = q && q < cw - 1 ? (d[i + 1] - d[i - 1]) / 2 : 0, gy = j && j < ch - 1 ? (d[i + cw] - d[i - cw]) / 2 : 0, v = Math.round((clamp(d[i], -127, 127) + 128) / 256 * 65535); bytes[i * 4] = v >> 8; bytes[i * 4 + 1] = v & 255; bytes[i * 4 + 2] = clamp((gx + 1) * 127.5, 0, 255); bytes[i * 4 + 3] = clamp((gy + 1) * 127.5, 0, 255); }
    const b = boxOf(stage); Object.assign(G, { d, who, deep, cw, ch, bytes, pad, x: b.x - pad, y: b.y - pad, w: cw, h: ch, tex: null, dye: null, old: null, gl: null }); colour();
  }

  /* ---------- How a country looks ---------- */
  const R = Math.SQRT1_2, DOTS = (x, y, p, r) => { const c = .8776, s = .4794, u = (x * c + y * s) / p, v = (y * c - x * s) / p; return clamp(.5 + r - hypot(u - Math.round(u), v - Math.round(v)) * p, 0, 1); }, BAR = (t, p, w) => clamp(.5 + w / 2 - abs(t - Math.round(t / p) * p), 0, 1), WAVE = (x, y, p, w) => BAR(y + 4 * sin(x / 9), p, w);
  /* Two inks: pale and dark tones of each, crossed with shapes, so they work in black and white and for any colour vision */
  const TWO = [[0, 0], [1, 0], [0, 1], [1, 2], [0, 2], [1, 1], [0, 3], [1, 4], [0, 5], [1, 3], [0, 4], [1, 5], [0, 6], [1, 6], [0, 7], [1, 7], [0, 8], [1, 8], [0, 9], [1, 9]];
  const CUT = [() => 0, (x, y) => BAR((x + y) * R, 26, 11), (x, y) => DOTS(x, y, 25, 7), (x, y) => WAVE(x, y, 24, 9), (x, y) => BAR(x, 22, 9), (x, y) => max(BAR(x, 26, 5), BAR(y, 26, 5)), (x, y) => BAR((x - y) * R, 14, 5), (x, y) => DOTS(x, y, 14, 3.4), (x, y) => BAR(y, 20, 8), (x, y) => max(BAR((x + y) * R, 24, 4), BAR((x - y) * R, 24, 4))];
  /* Boiled sweets: after the last colour they come round again with milk-white stripes, then spots, then waves */
  const MILK = [() => 0, (x, y) => BAR((x + y) * R, 30, 11), (x, y) => DOTS(x, y, 27, 7), (x, y) => WAVE(x, y, 26, 9), (x, y) => BAR(x, 24, 8)];
  const sweet = () => inkset.stains?.length ? [...new Set(inkset.stains)] : null;
  function colour() {
    if (!G?.who) return; const { who, d, deep, cw, ch, pad } = G, S = sweet(), dye = new Uint8Array(cw * ch * 4), c = G.sheet ||= document.createElement('canvas'), q = small() ? .8 : 1; c.width = cw; c.height = ch; const x = c.getContext('2d'), im = x.createImageData(cw, ch), P = im.data, clear = CLEAR.map(v => v * 255);
    const mixed_ = (a, b, t) => a.map((v, j) => (v + (b[j] - v) * t) * 255), paper = rgb(inkset.paper), inks = [rgb(inkset.sky), rgb(inkset.sun)];
    const looks = groups.map(g => { const n = max(0, g.nth), on = (!pick || pick === g) && g.nth >= 0; if (!on) return { g, on: g.nth < 0 && (!pick || pick === g), a: clear, b: clear, f: null }; if (S) return { g, on, a: rgb(S[n % S.length]).map(v => v * 255), b: null, f: MILK[Math.floor(n / S.length) % MILK.length] };
      const [i, k] = TWO[n % TWO.length], t = i ? .8 : .56; return { g, on, a: mixed_(paper, inks[i], t), b: mixed_(paper, inks[i], t * .18), f: CUT[k] }; });
    for (let i = 0, y = 0; y < ch; y++) for (let X = 0; X < cw; X++, i++) { const w = who[i], L = w === NONE ? null : looks[w], T = L ? L.a : clear; const m = L?.f ? L.f(X / q, y / q) : 0; for (let j = 0; j < 3; j++) dye[i * 4 + j] = L?.b ? T[j] + (L.b[j] - T[j]) * m : T[j] + (255 - T[j]) * m * .5; dye[i * 4 + 3] = deep[i];
      if (L?.on && L.g.nth < 0 && d[i] < -4) { P[i * 4 + 2] = 255 * (L.g.code === SEA ? (small() ? .2 : .34) * WAVE(X, y, small() ? 11 : 14, 1.6) : DOTS(X, y, small() ? 9 : 11, 1.7)); P[i * 4 + 3] = 255; } }
    x.putImageData(im, 0, 0); G.next = dye;
  }
  function paint(p) { if (!G?.sheet) return; const c = p.x; c.save(); c.globalCompositeOperation = 'source-over'; c.drawImage(G.sheet, G.x, G.y, G.w, G.h); c.restore(); }

  /* The page's own glass, cut to any shape and stained in many colours at once */
  const MELT = NOISE + `uniform sampler2D print, field, dyeA, dyeB; uniform vec4 box; uniform vec3 paper; uniform vec2 light, fsize; uniform float dpr, body, stain, turned, swept;
vec3 see(vec2 s){ return texture2D(print, clamp(s, vec2(0.), size) / size).rgb; }
vec4 raw(vec2 c){ vec4 v = texture2D(field, (clamp(c, vec2(0.), fsize - 1.) + .5) / fsize); return vec4((v.r * 65280. + v.g * 255.) / 65535. * 256. - 128., v.ba * 2. - 1., 0.); }
vec4 F(vec2 q){ vec2 c = q - .5, i = floor(c), f = c - i; return mix(mix(raw(i), raw(i + vec2(1, 0)), f.x), mix(raw(i + vec2(0, 1)), raw(i + 1.), f.x), f.y); }
void main(){
  vec2 o = p - box.xy; vec4 fd = F(o); float d = fd.x; if (d > 1.) discard;
  vec4 ca = texture2D(dyeA, o / fsize), cb = texture2D(dyeB, o / fsize); float bevel = max(cb.a * 63.75, 8.); vec3 dye = mix(ca.rgb, cb.rgb, turned);
  dye = mix(vec3(.9, .94, .97), dye, smoothstep(0., .14, swept * 1.34 - o.y / fsize.y - .18 * noise(p * .012)));
  float steep = clamp(length(fd.yz), 0., 1.); vec2 out2 = fd.yz / max(length(fd.yz), .001);
  float t = clamp(-d / bevel, 0., 1.), e = (1. - t) * smoothstep(.0, .5, steep), s = min(pow(e, 1.6) * pow(max(1. - pow(e, 2.6), .0006), 1./2.6 - 1.), 14.), rise = pow(max(1. - pow(e, 2.6), 0.), 1./2.6);
  float ti = atan(s), thick = bevel * (.55 + rise); vec3 x;
  float r1 = thick * tan(ti - asin(sin(ti)/1.42)), r2 = thick * tan(ti - asin(sin(ti)/1.52)), r3 = thick * tan(ti - asin(sin(ti)/1.64));
  x.r = see(p - out2*r1).r; x.g = see(p - out2*r2).g; x.b = see(p - out2*r3).b;
  x *= pow(dye, vec3(stain + 1.15*pow(e, 2.2)));
  float crest = smoothstep(20., 100., -d); x = mix(x, min(paper*1.03, 1.), body * (.35 + .65*crest) * t);          // thick glass is brighter in the middle
  vec2 away = light - p, l = away / (length(away) + 260.); vec3 n = normalize(vec3(out2 * s, 1.)), L = normalize(vec3(l * 1.1, .8)), L2 = normalize(vec3(-l * 1.1, .55));
  float grain = noise(p*1.35), shine = pow(max(dot(n, normalize(L + vec3(0,0,1))), 0.), 34.), back = pow(max(dot(n, normalize(L2 + vec3(0,0,1))), 0.), 46.);
  shine *= smoothstep(.0, .3, e); back *= smoothstep(.0, .3, e);
  float along = dot(out2, l), rim = smoothstep(2.6, .4, abs(d + 1.5));
  x += (shine*.62 + back*.3) * (.72 + .56*grain); x = mix(x, vec3(1.), rim * (.22 + .78*pow(abs(along), 1.6)) * (.75 + .4*grain));
  x *= 1. + (grain - .5)*.07; x = mix(x, vec3(1.), step(.985, noise(p*.55 + 70.)) * .4 * t);
  gl_FragColor = vec4(x, clamp(.5 - d*dpr, 0., 1.));
}`;
  function start(gl) { const mk = (t, s) => { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); return q; }, pr = gl.createProgram(), fs = mk(gl.FRAGMENT_SHADER, MELT); gl.attachShader(pr, mk(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, fs); gl.bindAttribLocation(pr, 0, 'v'); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.error('pools', gl.getShaderInfoLog(fs)); return null; } const u = {}; for (let i = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(pr, i).name; u[n] = gl.getUniformLocation(pr, n); } return { pr, u }; }
  const tex = (gl, u, b, near) => { const t = gl.createTexture(), f = near ? gl.NEAREST : gl.LINEAR; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); for (const [a, v] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, v); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, G.cw, G.ch, 0, gl.RGBA, gl.UNSIGNED_BYTE, b); return t; };
  function draw() {
    const gl = press.gl; if (!(press.P.pools ||= start(gl))) return; if (G.gl !== gl) { G.gl = gl; G.tex = G.dye = G.old = null; }
    G.tex ||= tex(gl, 3, G.bytes, true); if (G.next || !G.dye) { if (G.old && G.old !== G.dye) gl.deleteTexture(G.old); G.old = G.dye; G.last = G.next || G.last; G.next = null; G.dye = tex(gl, 5, G.last); G.old ||= G.dye; }
    [G.tex, G.old, G.dye].forEach((t, i) => { gl.activeTexture(gl.TEXTURE3 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    const u = press.use('pools', { up: -1, dpr: press.k, paper: rgb(inkset.paper), light: press.light, body: .15, stain: inkset.stains ? inkset.stain ?? .95 : .95, turned: mixed, swept, box: [G.x, G.y, G.w, G.h], fsize: [G.cw, G.ch] }); gl.uniform1i(u.field, 3); gl.uniform1i(u.dyeA, 4); gl.uniform1i(u.dyeB, 5); press.quad(u, G.x, G.y, G.w, G.h); gl.useProgram(press.P.glass.pr);
  }
  /* No WebGL: the same drops in flat colour, with a darker edge and a line of light */
  function plainly(x, k) {
    const { d, bytes, deep, cw, ch } = G, dye = G.next || G.last, sheet_ = () => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; const y = c.getContext('2d'), im = y.createImageData(cw, ch); return { c, y, im, P: im.data }; }, A = sheet_(), B = sheet_(); let P = A.P;
    for (let i = 0; i < cw * ch; i++) { if (d[i] > 1) continue; const e = clamp(1 + d[i] / max(6, deep[i] / 6), 0, 1), p = .95 + 1.3 * e * e; for (let j = 0; j < 3; j++) P[i * 4 + j] = 255 * (dye[i * 4 + j] / 255) ** p; P[i * 4 + 3] = 255 * clamp(.5 - d[i], 0, 1); }
    A.y.putImageData(A.im, 0, 0); x.save(); x.globalCompositeOperation = 'multiply'; x.drawImage(A.c, G.x * k, G.y * k, G.w * k, G.h * k); P = B.P;
    for (let i = 0; i < cw * ch; i++) { const nx = bytes[i * 4 + 2] / 127.5 - 1, ny = bytes[i * 4 + 3] / 127.5 - 1, f = -(nx * .55 + ny * .83), q = -d[i]; P[i * 4] = P[i * 4 + 1] = P[i * 4 + 2] = 255; P[i * 4 + 3] = q < 0 ? 0 : 200 * clamp((f - .55) * 2.4, 0, 1) * clamp(1 - abs(q - deep[i] / 14 - 2) / 4, 0, 1); }
    B.y.putImageData(B.im, 0, 0); x.globalCompositeOperation = 'source-over'; x.drawImage(B.c, G.x * k, G.y * k, G.w * k, G.h * k); x.restore(); G.last = dye;
  }
  function pane() {
    if (!stage || !G || !drops.length) return []; if (press.gl && G.tex) for (const t of new Set([G.tex, G.dye, G.old])) press.gl.deleteTexture(t); melt(); mixed = 1; arrive(); return [{ x: G.x, y: G.y, w: G.w, h: G.h, r: 0, bevel: 0, body: 0, zoom: 1, draw, flat: plainly }];
  }
  /* The colour runs down through the drops once, the first time they're on screen */
  let watch = null;
  function arrive() { if (came || calm.matches) return; swept = 0; watch?.disconnect(); const o = watch = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; o.disconnect(); came = true; if (!press.gl) { swept = 1; return; } turn(1100, f => { swept = 1 - (1 - f) ** 2; }); }, { threshold: .25 }); o.observe(stage); }
  return { make, set, glass: pane, forget() { pick = null; }, seen: () => ({ st: G.st, drops: drops.map(d => ({ code: d.code, a: d.a, x: d.x, y: d.y, r: d.r, rows: [...d.say.in, ...(d.say.out?.rows || [])].map(q => q.t).filter(Boolean) })), h: G.h0, w: G.w0, worst: G.worst }) };
})();
/* The switch between years. The flight map has one of its own */
function switcher(on = year) {
  const names = Object.keys(years); if (names.length < 2) return null; const s = el('div', 'switch'); s.setAttribute('role', 'group'); s.setAttribute('aria-label', 'Year');
  for (const y of names) { const b = el('button', 'pill' + (y === on ? ' glass' : ''), y); b.type = 'button'; b.setAttribute('aria-pressed', y === on); b.onclick = () => { if (y !== on) turnTo(y, b.closest('section').classList[0]); }; s.append(b); } return s;
}
/* ---------- The flight map: land printed in one ink, and every route over it in another ---------- */
let land = null; // [[x, y, dx, dy...]] in tenths of a degree, from Natural Earth
const RAD = Math.PI / 180, turnOf = x => ((x % 360) + 540) % 360 - 180;
/* The shortest way round the world, as points; longitude keeps counting past 180 so the line never jumps */
function greatCircle(a, b) {
  const v = ([lat, lon]) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)], A = v(a), B = v(b), w = Math.acos(Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2]))), n = Math.max(2, Math.ceil(w / RAD / 1.5)), out = [];
  if (w < 1e-4 || Math.PI - w < 1e-3) return [a, b];
  for (let i = 0; i <= n; i++) { const p = Math.sin((1 - i / n) * w) / Math.sin(w), q = Math.sin(i / n * w) / Math.sin(w), [x, y, z] = [0, 1, 2].map(k => p * A[k] + q * B[k]); let lon = Math.atan2(y, x) / RAD; if (i) lon = out[i - 1][1] + turnOf(lon - out[i - 1][1]); out.push([Math.asin(Math.max(-1, Math.min(1, z))) / RAD, lon]); }
  return out;
}
function readRoutes(F) {
  const ports = new Map(), ways = new Map(), ok = (a, o) => num(a) !== null && num(o) !== null && Math.abs(a) <= 85 && Math.abs(o) <= 180;
  for (const r of list(F?.routes).slice(0, 400)) { const a = code(r.from), b = code(r.to), n = Math.min(999, Math.max(1, Math.round(num(r.count) ?? 1))); if (!a || !b || a === b || !ok(r.fromLat, r.fromLon) || !ok(r.toLat, r.toLon)) continue;
    for (const [c, city, lat, lon] of [[a, r.fromCity, r.fromLat, r.fromLon], [b, r.toCity, r.toLat, r.toLon]]) { const p = ports.get(c) || { code: c, city: str(city, 50) || c, lat, lon, n: 0 }; p.n += n; ports.set(c, p); }
    const k = [a, b].sort().join(), w = ways.get(k) || { a, b, n: 0 }; w.n += n; ways.set(k, w); } // there and back is one line, drawn heavier
  for (const w of ways.values()) { const a = ports.get(w.a), b = ports.get(w.b); w.line = greatCircle([a.lat, a.lon], [b.lat, b.lon]); }
  return { ports: [...ports.values()].sort((a, b) => b.n - a.n), ways: [...ways.values()].sort((a, b) => a.n - b.n) };
}
/* Fit the map to the routes. A flat map is cut where nobody flew, or where the fewest routes cross, so a Pacific crossing stays whole
   if it can. On a narrow screen, routes that reach round the world go on a round map instead, centred on them: nothing is cut at all. */
function frame({ ways }, b, pad, narrow) {
  const pts = ways.flatMap(w => w.line), w = b.w - pad.l - pad.r, h = b.h - pad.t - pad.b, X0 = b.x + pad.l + w / 2, Y0 = b.y + pad.t + h / 2; let west = -170, east = 190, south = -50, north = 72, whole = !pts.length;
  if (pts.length) {
    const cross = new Float64Array(360); for (const r of ways) { const seen = new Set(); for (let i = 1; i < r.line.length; i++) { const p = r.line[i - 1][1], q = r.line[i][1]; for (let x = Math.floor(Math.min(p, q)); x <= Math.max(p, q); x++) seen.add(((x % 360) + 360) % 360); } for (const x of seen) cross[x] += r.n; }
    const least = Math.min(...cross); let gap = 0, from = 0; for (let i = 0, run = 0; i < 720; i++) { run = cross[i % 360] === least ? run + 1 : 0; if (run > gap && run <= 360) { gap = run; from = i - run + 1; } }
    if (least) { west = from + gap / 2; east = west + 360; whole = true; } else { west = from + gap; east = from + 360; } south = Math.min(...pts.map(p => p[0])); north = Math.max(...pts.map(p => p[0]));
  }
  if (narrow && pts.length && east - west > 100) {
    const v = [0, 0, 0]; for (const [a, o] of pts) { v[0] += Math.cos(a * RAD) * Math.cos(o * RAD); v[1] += Math.cos(a * RAD) * Math.sin(o * RAD); v[2] += Math.sin(a * RAD); } const la = Math.atan2(v[2], Math.hypot(v[0], v[1])), lo = Math.atan2(v[1], v[0]);
    const put = (a, o) => { a *= RAD; o = o * RAD - lo; const c = Math.acos(Math.max(-1, Math.min(1, Math.sin(la) * Math.sin(a) + Math.cos(la) * Math.cos(a) * Math.cos(o)))), k = c < 1e-6 ? 1 : c / Math.sin(Math.max(1e-3, c)); return [k * Math.cos(a) * Math.sin(o), -k * (Math.cos(la) * Math.sin(a) - Math.sin(la) * Math.cos(a) * Math.cos(o))]; };
    const q = pts.map(p => put(...p)), x1 = Math.min(...q.map(p => p[0])), x2 = Math.max(...q.map(p => p[0])), y1 = Math.min(...q.map(p => p[1])), y2 = Math.max(...q.map(p => p[1])), z = Math.min(w / (x2 - x1), h / (y2 - y1));
    return { turns: [0], at: (a, o) => { const [x, y] = put(a, o); return [X0 + (x - (x1 + x2) / 2) * z, Y0 + (y - (y1 + y2) / 2) * z]; }, near: o => o };
  }
  const k = north > 66 || south < -50 || east - west > 150 ? .8 : 1, Y = lat => Math.log(Math.tan(Math.PI / 4 + k * lat * RAD / 2)) / k / RAD, z = !pts.length ? b.w / 360 : Math.min((whole ? b.w : w) / Math.max(east - west, 26), h / Math.max(Y(north) - Y(south), 15)), cx = turnOf((west + east) / 2), cy = (Y(south) + Y(north)) / 2, mid = whole ? b.x + b.w / 2 : X0;
  return { turns: [-360, 0, 360], at: (a, o) => [mid + (o - cx) * z, Y0 - (Y(Math.max(-84, a)) - cy) * z], near: o => cx + turnOf(o - cx) };
}
/* The map opens on this year, or on the latest one with any flights, so January doesn't start with an empty world. Its switch is its own. */
const flew = y => readRoutes(years[y]?.flights).ways.length > 0;
let mapYear = null; // set once a year is picked on the map
function theMap() {
  const names = Object.keys(years), year = years[mapYear] ? mapYear : names.filter(flew).at(-1), Y = years[year]; if (!Y || !shows('flights') || !Array.isArray(Y.flights?.routes) || !Object.values(years).some(y => list(y.flights?.routes).length)) return null;
  const F = Y.flights, R = readRoutes(F), done = Y.elapsed >= Y.total, n = num(F.count) ?? R.ways.reduce((s, w) => s + w.n, 0), e = el('section', 'map'), m = el('div', 'chartmap'), tags = [];
  e.append(el('div', 'top', el('h2', '', n ? `Where I flew in ${year}` : `No flights in ${year}${done ? '' : ' yet'}`), switcher(year)), m);
  if (R.ways.length) { const ul = el('ul', 'sr'); for (const w of [...R.ways].reverse()) { const c = q => R.ports.find(p => p.code === q).city; ul.append(el('li', '', `${c(w.a)} and ${c(w.b)}, ${many(w.n, 'flight')}`)); } m.append(ul); }
  for (const p of R.ports) { const t = el('span', 'tag', p.code); t.setAttribute('aria-hidden', 'true'); tags.push(t); m.append(t); }
  const facts = n ? [[n0(n), n === 1 ? 'flight' : 'flights'], num(F.distanceKm) ? split(dist(F.distanceKm)) : null, num(F.hoursInAir) ? [n0(F.hoursInAir), 'hours in the air'] : null, num(F.airports) ? [n0(F.airports), F.airports === 1 ? 'airport' : 'airports'] : null].filter(Boolean) : [];
  if (facts.length) e.append(tiles(facts.map(([n, l]) => small1(n, l))));
  if (!R.ways.length) e.classList.add('empty');
  let M = null; const small = () => W < 620;
  /* Airport codes go beside their marks, busiest first, off the routes if there's room, and one that would cover another is left off */
  e.set = () => {
    const b = boxOf(m); M = frame(R, { x: 0, y: b.y, w: W, h: b.h }, small() ? { l: 34, r: 34, t: 30, b: 34 } : { l: 90, r: 90, t: 40, b: 60 }, small());
    const ink = []; for (const w of R.ways) for (const turn of M.turns) w.line.forEach(([lat, lon], i) => { if (!i) return; const c = M.at(lat, lon + turn), a = M.at(w.line[i - 1][0], w.line[i - 1][1] + turn), n = Math.min(60, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 5)); for (let k = 0; k < n; k++) ink.push([a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n]); });
    const under = q => ink.filter(([x, y]) => x > q[0] && x < q[0] + q[2] && y > q[1] && y < q[1] + q[3]).length, taken = R.ports.map(p => { const s = mark(p); [p.x, p.y] = M.at(p.lat, M.near(p.lon)); return [p.x - s / 2, p.y - s / 2, s, s]; }), hits = (a, c) => a[0] < c[0] + c[2] && a[0] + a[2] > c[0] && a[1] < c[1] + c[3] && a[1] + a[3] > c[1];
    R.ports.forEach((p, i) => { const t = tags[i]; t.hidden = false; const w = t.offsetWidth, h = t.offsetHeight, s = mark(p) / 2 + 5, spot = [[p.x + s, p.y - h / 2], [p.x - s - w, p.y - h / 2], [p.x - w / 2, p.y - s - h], [p.x - w / 2, p.y + s], [p.x + s * .4, p.y - s - h * .7], [p.x - s * .4 - w, p.y - s - h * .7], [p.x + s * .4, p.y + s - h * .3], [p.x - s * .4 - w, p.y + s - h * .3]].map(([x, y]) => [x, y, w, h]).filter(q => q[0] > 6 && q[0] + w < W - 6 && q[1] > b.y && !taken.some((c, j) => j !== i && hits(q, c))).map(q => [under(q), q]).sort((a, c) => a[0] - c[0])[0]?.[1];
      if (!spot) { t.hidden = true; return; } taken.push(spot); t.style.left = spot[0] - b.x + 'px'; t.style.top = spot[1] - b.y + 'px'; });
  };
  e.glass = () => []; live.push(e);
  const mark = p => (small() ? 9 : 13) + Math.min(small() ? 5 : 9, Math.sqrt(p.n - 1) * 2.4);
  paints.push(p => {
    if (!M) return; const a = boxOf(m), B = boxOf(e), top = a.y - 8, bottom = B.y + B.h, x = p.x; x.save(); x.beginPath(); x.rect(0, top, W, bottom - top); x.clip();
    const { land: [ground, tone], route, port } = { land: ['land', 1], route: 'sky', port: 'sun', ...inkset.map };
    if (land) { p.ink(INKS[ground], tone); x.beginPath(); for (const r of land) for (const turn of M.turns) { let lon = 0, lat = 0, lo = 1e9, hi = -1e9; const q = []; for (let i = 0; i < r.length; i += 2) { lon += r[i]; lat += r[i + 1]; const c = M.at(lat / 10, lon / 10 + turn); lo = Math.min(lo, c[0]); hi = Math.max(hi, c[0]); q.push(c); } if (hi < 0 || lo > W) continue; q.forEach((c, i) => x[i ? 'lineTo' : 'moveTo'](...c)); x.closePath(); } x.fill('evenodd');
      x.globalCompositeOperation = 'multiply'; const f = x.createLinearGradient(0, top, 0, bottom), d = Math.min(.2, 70 / (bottom - top)); f.addColorStop(0, '#000'); f.addColorStop(d, '#fff'); f.addColorStop(1 - d, '#fff'); f.addColorStop(1, '#000'); x.fillStyle = f; x.fillRect(0, top, W, bottom - top); }
    x.lineCap = x.lineJoin = 'round'; for (const w of R.ways) { p.ink(INKS[route], 1); x.lineWidth = (small() ? 2.6 : 3.4) + Math.min(small() ? 5 : 8, Math.sqrt(w.n - 1) * (small() ? 1.5 : 2.4)); x.beginPath(); for (const turn of M.turns) w.line.forEach(([lat, lon], i) => x[i ? 'lineTo' : 'moveTo'](...M.at(lat, lon + turn))); x.stroke(); }
    for (const q of [...R.ports].reverse()) { const s = mark(q), g = small() ? 1.5 : 2.5; p.bare(q.x - s / 2 - g, q.y - s / 2 - g, s + 2 * g, s + 2 * g, s * .4); p.box(INKS[port], q.x - s / 2, q.y - s / 2, s, s, s * .3); p.box(INKS[route], q.x - s / 2, q.y - s / 2, s, s, s * .3); }
    x.restore();
  });
  if (!land) json(HOME + 'assets/land.json').then(d => { if (Array.isArray(d)) { land = d; if (e.isConnected) again([e]); } }).catch(() => {});
  return e;
}
const split = s => { const i = s.lastIndexOf(' '); return [s.slice(0, i), s.slice(i + 1)]; };
/* Totals for the week, month and year, with what to call each. If counting began partway through one, it says since when. */
function periods(T, since) {
  const ref = today(), from = isDay(since) ? since.slice(0, 10) : '', wk = iso(at(ref) - ((new Date(at(ref)).getUTCDay() + 6) % 7) * DAY);
  return [[num(T?.week), 'this week', wk], [num(T?.month), month(ref), ref.slice(0, 7) + '-01'], [num(T?.year), `in ${ref.slice(0, 4)}`, ref.slice(0, 4) + '-01-01']].filter(v => v[0] !== null).map(([v, l, start]) => [v, from > start ? `since ${niceDay(from)}` : l]).filter((v, i, a) => a.findIndex(q => q[0] === v[0]) === i);
}
/* One number to show. A count that began partway through is given whole, with the day it began; otherwise the shortest time with anything in it. */
function tally(T, since) {
  const all = periods(T, since).filter(v => v[0] > 0), part = all.filter(v => v[1].startsWith('since ')); return part.at(-1) || all[0];
}
/* ---------- The numbers: small boxes of glass in full rows, each a figure and a few words. Some have a picture beside them ---------- */
/* Pictures in the glass are cut out of whatever's under them, so their ink stays clean */
const chip = (p, x, y, w, h, t = 1, i = markInk()) => { const r = Math.min(w, h) * .27; p.bare(x, y, w, h, r); p.box(i, x, y, w, h, r, t); };
const month = ref => `in ${inUTC(ref, { month: 'long' })}`;
const figure = (n, l, cls = 'big') => el('p', 'figure', el('span', cls, String(n)), ' ', el('span', '', l));
const small1 = (n, l) => el('div', 'tile glass', figure(n, l));
/* A wide box: figures on the left, the first one large, and a picture or a list on the right */
const wide = (id, figures, side) => { figures = figures.filter(f => f && f[0] !== null); return el('div', 'tile glass wide ' + id + (side && figures.length ? '' : ' one'), figures.length ? el('div', 'figures', ...figures.slice(0, 2).map(([n, l], i) => figure(n, l, i ? 'big next' : 'big'))) : null, side); };
/* A row always fills its width, however many boxes it's given */
const tiles = (a, cls = '') => { a = a.filter(Boolean); if (!a.length) return null; const r = el('div', ('tiles ' + cls).trim(), ...a); r.style.setProperty('--n', a.length); r.dataset.n = a.length; return r; };
/* A column for each day */
function columns(rows, unit, tell) {
  const pic = el('div', 'chart', ...rows.map(([d]) => { const w = inUTC(d, { weekday: 'short' }); return el('span', '', w[0], el('b', '', w.slice(1))); })), top = Math.max(1, ...rows.map(r => r[1])); pic.setAttribute('role', 'img'); pic.setAttribute('aria-label', rows.map(([d, v]) => `${niceDay(d)}, ${tell(v)}`).join('. '));
  paints.push(p => { const b = boxOf(pic); [...pic.children].forEach((c, i) => { const q = boxOf(c), high = b.h - q.h - 4, s = Math.min(q.w * .92, high / Math.max(3, top / unit)), g = s * .05, x = q.x + (q.w - s) / 2; if (!rows[i][1]) return p.box(markInk(), q.x + q.w / 2 - 2.5, b.y + high - 5, 5, 5, 1.5); for (let k = 0, left = rows[i][1] / unit; left > .1 || (!k && left > 0); k++, left--) { const h = Math.max(3, (s - 2 * g) * Math.min(1, left)); chip(p, x + g, b.y + high - k * s - g - h, s - 2 * g, h); } }); });
  return pic;
}
const PART = {
  steps(d) {
    const S = d.steps; if (!S) return null; const ref = dayOf(S.asOf) || today(), wk = list(S.week?.days).filter(x => isDay(x.date) && num(x.steps) !== null).slice(-7), mean = v => num(v?.dailyAverage) || null, w = mean(S.week), rest = toDate(ref, S.month, S.year, mean); if (wk.length < 2 && !w && !rest.length) return null;
    const top = Math.max(1, ...wk.map(w => w.steps)), unit = [500, 1000, 2000, 2500, 5000, 10000, 20000].find(v => top / v <= 5) || 50000;
    return wide('steps', [w && [n0(w), old(ref) ? `steps a day in the week to ${niceDay(ref)}` : 'steps a day this week'], ...rest.map(([l, v]) => [n0(mean(v)), `steps a day ${l}`])], wk.length > 1 ? columns(wk.map(w => [w.date, w.steps]), unit, v => `${n0(v)} steps`) : null);
  },
  code(d) {
    const C = d.code; if (!C) return null; const days = list(C.days).filter(x => isDay(x.date) && num(x.count) !== null).slice(-7), ref = days.at(-1)?.date || today(), rest = toDate(ref, C.month, C.year, num), w = num(C.week); if (w === null && !rest.length) return null;
    const top = Math.max(1, ...days.map(x => x.count)), unit = [1, 2, 3, 5, 10, 20, 50, 100].find(v => top / v <= 5) || 200, word = v => `GitHub ${v === 1 ? 'contribution' : 'contributions'}`;
    return wide('code', [w !== null && [n0(w), `${word(w)} this week`], ...rest.map(([l, v]) => [n0(v), l])], days.length > 1 ? columns(days.map(x => [x.date, x.count]), unit, v => many(v, 'contribution')) : null);
  },
  flights(d) {
    const F = d.flights?.latest; if (!F) return null; const a = str(F.fromCity, 50) || str(F.from, 4), z = str(F.toCity, 50) || str(F.to, 4), A = code(F.from), B = code(F.to); if (!a || !z) return null;
    const km = num(F.distanceKm), min = num(F.durationMin), late = num(F.delayMin); let pic = null;
    if (A && B) { const way = el('i'); pic = el('div', 'way', el('span', '', A), way, el('span', '', B)); pic.setAttribute('aria-hidden', 'true'); paints.push(p => { const q = boxOf(way), n = Math.max(4, Math.round(q.w / 15)), z = Math.min(q.w / n * .74, 11); for (let i = 0; i < n; i++) chip(p, q.x + i / (n - 1) * (q.w - z), q.y + (q.h - z) * (1 - Math.sin(i / (n - 1) * Math.PI)), z, z); }); }
    const facts = [km && split(dist(km)), min && [span(min), 'in the air'], late !== null && (Math.abs(late) > 4 ? [`${n0(Math.abs(late))} min`, late > 0 ? 'late' : 'early'] : ['On time', 'landing'])].filter(Boolean);
    return el('div', 'tile glass wide last', el('div', '', el('p', '', ['Last flight', str(F.number, 12), isDay(F.date) ? niceDay(F.date) : ''].filter(Boolean).join(', ')), el('p', 'name', `${a} to ${z}`)), pic, facts.length ? el('div', 'figures', ...facts.map(([n, l]) => figure(n, l, 'big next'))) : null);
  },
  song(d) {
    const M = track(d); if (!M) return null; const box = el('i'), src = safe(M.artworkUrl, 'art'); if (src) photo(src);
    paints.push(p => { const q = boxOf(box), s = q.w, im = art.get(src); if (im) return halftone(p, im, q, 14); const m = markInk(), o = m === SUN ? LAND : SUN; p.bare(q.x, q.y, s, s, s * .24); for (const [i, k] of [[m, 1], [o, .68], [m, .36]]) { if (k < 1) p.bare(q.x + s * (1 - k) / 2, q.y + s * (1 - k) / 2, s * k, s * k, s * k * .24); p.box(i, q.x + s * (1 - k) / 2, q.y + s * (1 - k) / 2, s * k, s * k, s * k * .24); } });
    return el('div', 'tile glass wide cover', box, el('div', '', el('p', '', M.lead), el('p', 'name' + (M.title.length > 34 ? ' long' : ''), linked(M.title, M.href)), M.by ? el('p', '', M.by) : null));
  },
  music(d) {
    const tops = list(d.music?.topArtists).map(a => [str(a.name, 60), num(a.plays)]).filter(a => a[0]).slice(0, 4), h = periods(d.music?.hours, d.music?.hours?.since); if (!tops.length && !h.length) return null;
    return wide('music', h.slice(0, 2).map((v, i) => [n1(v[0]), `${v[0] === 1 ? 'hour' : 'hours'}${i ? '' : ' of music'} ${v[1]}`]), tops.length ? el('ul', '', ...tops.map(([n, p]) => el('li', '', el('span', '', n), p ? el('span', 'n', many(p, 'play')) : null))) : null);
  },
  films(d) {
    const F = d.films, seen = list(F?.recent).filter(f => str(f.title)).slice(0, 4), count = num(F?.yearCount); if (!seen.length && !count) return null;
    const ul = el('ul', '', ...seen.map(f => { const r = num(f.rating), li = el('li', '', el('span', '', linked(str(f.title, 90), safe(f.url, 'film')))); if (r > 0 && r <= 5) { const i = el('i'); i.setAttribute('role', 'img'); i.setAttribute('aria-label', `${n1(r)} out of 5`); li.append(i); paints.push(p => { const q = boxOf(i), s = q.w / 5, z = s * .84; for (let k = 0; k < 5; k++) { const w = Math.min(1, r - k); if (w > .2) chip(p, q.x + k * s, q.y + (q.h - z) / 2, z * w, z); else p.box(markInk(), q.x + k * s + z * .36, q.y + q.h / 2 - z * .14, z * .28, z * .28, z * .08); } }); } return li; }));
    return wide('films', [count ? [n0(count), `${count === 1 ? 'film' : 'films'} watched in ${today().slice(0, 4)}`] : seen.length ? ['Films', 'I watched lately'] : null], seen.length ? ul : null);
  },
};
/* The climb: a mountain of the height it matches, printed. The number stands at the height reached, with a line of marks across to the slope. */
function mountain(d) {
  const C = d.climbed, v = [[num(C?.metres?.year), `in ${today().slice(0, 4)}`], [num(C?.metres?.month), month(today())]].find(q => q[0]); if (!shows('climbed') || !v) return null;
  const peak = str(C.peak?.name, 60) && num(C.peak?.metres) > 0 ? C.peak : null, up = /^mi/.test(config.units.distance) ? [3.28084, 'feet'] : [1, 'metres'], high = m => n0(m * up[0]), part = peak ? Math.max(.06, Math.min(1, v[0] / peak.metres)) : 1, tall = peak ? 1 : .34;
  const n = el('p', 'giant', high(v[0])), l = el('p', '', `${up[1]} climbed ${v[1]}`), words = el('div', 'height', n, l), top = peak ? el('p', 'peak', el('span', '', str(peak.name, 60)), el('br'), `${high(peak.metres)} ${up[1]}`) : null, e = el('section', 'mountain', words, top); let K = null;
  const small = () => W < 620;
  e.set = () => {
    const b = boxOf(e), x = small() ? W * .56 : W * .7, foot = b.y + b.h, head = b.y + (small() ? 236 : 96), H1 = (foot - head) * tall, y = foot - H1; K = { b, x, y, foot, L: small() ? W * .72 : W * .4, R: small() ? W * .6 : W * .36, H1 };
    const cy = K.cy = foot - H1 * part * .93; K.cx = x - K.L * (1 - part * .93);
    if (top) { top.style.left = Math.min(x + (small() ? 26 : 44), W - 16 - top.offsetWidth) - b.x + 'px'; const t = y - b.y - 26; top.style.top = (parseFloat(top.style.left) + b.x < x + 20 ? y - b.y - top.offsetHeight - 14 : t) + 'px'; }
    if (!small()) { const h = words.offsetHeight; words.style.top = Math.max(0, Math.min(b.h - h - 40, cy - b.y - n.offsetTop - n.offsetHeight * .55)) + 'px'; } else words.style.top = '0px';
  };
  e.glass = () => []; live.push(e);
  paints.push(p => {
    if (!K) return; const { x, y, foot, L, R, H1 } = K, c = p.x, rnd = i => { const s = Math.sin(i * 127.1 + str(peak?.name).length * 31.7) * 43758.5; return s - Math.floor(s) - .5; }, inks = { far: ['sky', .3], face: ['land', .5], shade: ['land', 1], ...inkset.peak };
    const edge = (x1, y1, x2, y2, rough, seed, n = 5) => { let a = [[x1, y1], [x2, y2]]; for (let k = 0; k < n; k++) { const o = [a[0]]; for (let i = 1; i < a.length; i++) { const [px, py] = a[i - 1], [qx, qy] = a[i], s = rough / 1.9 ** k; o.push([(px + qx) / 2 + rnd(seed + k * 50 + i) * s * .5, (py + qy) / 2 + rnd(seed + 9 + k * 50 + i) * s], a[i]); } a = o; } return a; };
    const fill = ([ink, t], pts) => { p.ink(INKS[ink], t); c.beginPath(); pts.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](...q)); c.closePath(); c.fill(); }, cut = pts => { c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.beginPath(); pts.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](...q)); c.closePath(); c.fill(); };
    c.save(); c.beginPath(); c.rect(0, K.b.y - 40, W, foot - K.b.y + 40); c.clip();
    const back = [[-20, foot], ...edge(-20, foot - H1 * .16, W * .2, foot - H1 * .38, H1 * .1, 300), ...edge(W * .2, foot - H1 * .38, W * .46, foot - H1 * .22, H1 * .12, 340), ...edge(W * .46, foot - H1 * .22, W * .92, foot - H1 * .56, H1 * .12, 380), ...edge(W * .92, foot - H1 * .56, W + 20, foot - H1 * .44, H1 * .08, 420), [W + 20, foot]]; fill(inks.far, back);
    const left = edge(x - L, foot, x, y, H1 * .07, 1), right = edge(x, y, x + R, foot, H1 * .1, 40), spine = edge(x, y, x - L * .06, foot, H1 * .26, 80); cut([...left, ...right]); fill(inks.face, [...left, ...right]); cut([...right, ...[...spine].reverse()]); fill(inks.shade, [...right, ...[...spine].reverse()]);
    if (peak && !small()) { const z = 7, y0 = K.cy, x0 = boxOf(n).x + boxOf(n).w + 26; p.ink(markInk(), 1); for (let q = x0; q < K.cx - 40; q += 20) p.box(markInk(), q, y0 - z / 2, z, z, 2); }
    c.restore();
  });
  return e;
}
/* Every number that needs no picture */
function counts(d) {
  const M = shows('meetings') ? d.meetings : null, mr = M && (dayOf(M.updatedAt) || today()), m = M && [[M.week, old(mr) ? `in the week to ${niceDay(mr)}` : 'this week'], [M.month, month(mr)], [M.year, `in ${mr.slice(0, 4)}`]].find(([v]) => num(v?.count) !== null), out = [], put = (v, one, more, l = '') => v && out.push([n1(v), `${v === 1 ? one : more} ${l}`.trim()]);
  const w = shows('dictated') && tally(d.dictated?.words, d.dictated?.since), c = shows('claude') && tally(d.claude?.messages, d.claude?.since), P = shows('writing') && [[num(d.writing?.words?.month), month(today())], [num(d.writing?.words?.year), `in ${today().slice(0, 4)}`]].find(v => v[0]), t = shows('tabs') && num(d.tabs?.open);
  if (w) put(w[0], 'word dictated', 'words dictated', w[1]); if (P) put(P[0], 'word published', 'words published', P[1]); if (c) put(c[0], 'message to Claude Code', 'messages to Claude Code', c[1]);
  if (m) { put(num(m[0].count), 'meeting', 'meetings', m[1]); put(num(m[0].hours), 'hour in meetings', 'hours in meetings', m[1]); } if (t > 0) put(t, 'tab open', 'tabs open', old(dayOf(d.tabs.updatedAt)) ? `on ${niceDay(d.tabs.updatedAt)}` : '');
  return out.map(([n, l]) => small1(n, l));
}
const part = (id, d, as = id) => shows(id) ? PART[as](d) : null;
function numbers(d) {
  const rows = [tiles([part('steps', d), part('code', d), part('flights', d)], 'wides'), tiles(counts(d)), tiles([part('music', d, 'song'), part('music', d), part('films', d)], 'wides')].filter(Boolean);
  rows.forEach((r, i) => { r.tints = [[1, 2, 0], [3, 4, 5, 0, 1, 2], [5, 3, 4]][i]; }); // which colours, so that no box touches one of its own
  return rows.length ? el('section', 'numbers', el('h2', 'sr', 'More numbers'), ...rows) : null;
}
/* Covers and posters go through the same halftone as everything else. They have to allow it (CORS); if not, they're left out. */
function photo(src) { if (art.has(src)) return; art.set(src, null); const im = new Image(); im.crossOrigin = 'anonymous'; im.referrerPolicy = 'no-referrer'; im.onload = () => { art.set(src, im); remake(); }; im.src = src; }
function halftone(p, im, q, r) {
  const n = 160, c = document.createElement('canvas'); c.width = n; c.height = Math.round(n * q.h / q.w); const x = c.getContext('2d'), k = Math.max(n / im.width, c.height / im.height); x.drawImage(im, (n - im.width * k) / 2, (c.height - im.height * k) / 2, im.width * k, im.height * k);
  let g; try { g = x.getImageData(0, 0, n, c.height); } catch { return; } const v = []; for (let i = 0; i < g.data.length; i += 4) v.push(g.data[i] * .3 + g.data[i + 1] * .59 + g.data[i + 2] * .11); const s = v.slice().sort((a, b) => a - b), lo = s[Math.floor(s.length * .04)], hi = Math.max(lo + 30, s[Math.floor(s.length * .96)]);
  v.forEach((t, i) => { g.data[i * 4] = 255 * Math.max(0, Math.min(1, 1 - (t - lo) / (hi - lo))); g.data[i * 4 + 1] = 255; g.data[i * 4 + 2] = g.data[i * 4]; g.data[i * 4 + 3] = 255; }); x.putImageData(g, 0, 0);
  p.bare(q.x, q.y, q.w, q.h, r); const z = p.x; z.save(); z.beginPath(); z.roundRect(q.x, q.y, q.w, q.h, r); z.clip(); z.globalCompositeOperation = 'source-over'; z.drawImage(c, q.x, q.y, q.w, q.h); z.restore();
}
/* ---------- The foot of the page. It lies flat and unprinted under the sheet, and lifting the sheet uncovers it ---------- */
function foot(d) {
  const used = { weather: weatherNow(d), steps: d.steps, flights: d.flights?.latest || flying() || $('.map'), map: $('.map'), climbed: $('.mountain .peak'), dictated: tally(d.dictated?.words, d.dictated?.since), claude: tally(d.claude?.messages, d.claude?.since), music: d.music, films: d.films, meetings: d.meetings, granola: shows('meetings') && list(d.meetings?.sources).includes('granola'), writing: d.writing?.words?.month || d.writing?.words?.year, code: d.code, type: true };
  const web = u => { try { return new URL(u).protocol === 'https:' ? u : null; } catch { return null; } }, ul = el('dl', 'credits');
  for (const s of list(config.sources)) if (used[s.for] && (s.for === 'map' || s.for === 'type' || s.for === 'granola' || shows(s.for))) ul.append(el('div', '', el('dt', '', str(s.what, 40)), ...list(s.links).map(([t, u]) => el('dd', '', linked(str(t, 60), web(u))))));
  const t = dayOf(d.updatedAt), last = el('div', 'last'); if (d.sample) last.append(el('p', '', 'Sample data. None of this is real.')); if (t) last.append(el('p', '', old(t) ? `Last updated on ${niceDay(t)}` : `Updated on ${niceDay(t)}`));
  try { const u = new URL(config.homeUrl, location.href); if (/^https?:$/.test(u.protocol)) { const a = el('a', '', u.hostname); a.href = u.href; last.append(el('p', '', a)); } } catch {}
  end.textContent = ''; end.append(el('h2', '', 'Acknowledgements and sources'), ul, last);
}
/* It's pinned to the bottom of the window. One that's taller than the window is pinned by its top instead, so all of it can be read. */
const pin = () => end.style.setProperty('--sink', Math.min(0, innerHeight - end.offsetHeight) + 'px');
/* The browser thinks a link under the sheet is already in view, so when one gets the keyboard the sheet moves off it */
end.addEventListener('focusin', e => {
  const q = e.target.getBoundingClientRect(), f = end.getBoundingClientRect(), o = q.top - f.top, H = sheet.offsetHeight, room = innerHeight; if (q.top > sheet.getBoundingClientRect().bottom + 8 && q.bottom < room - 8) return;
  scrollTo({ top: Math.max(H - Math.max(0, room - f.height) - o + 24, H + o + q.height + 24 - room), behavior: 'instant' });
});
/* A snap at the end. Once the scroll has come to rest with the foot half uncovered, the page carries on the way it was going, to fully open or
   fully closed. It never turns back on you, and any new touch, key or wheel takes over at once. A foot too tall to see whole is left alone. */
let settling = 0, waiting = 0, lastY = scrollY, way = 0, went = 0, held = false;
const letGo = e => { clearTimeout(waiting); if (settling) { cancelAnimationFrame(settling); settling = way = 0; lastY = scrollY; } if (e.deltaY) way = Math.sign(e.deltaY); };
function settle() {
  const open = root.scrollHeight - innerHeight, shut = open - end.offsetHeight, from = scrollY; if (calm.matches || held || settling || end.offsetHeight > innerHeight - 40 || !way || from < shut + 2 || from > open - 2) return;
  const to = way > 0 ? open : shut, long = 300 + Math.abs(to - from) * .5; let t0 = 0; went = 0;
  const go = t => { t0 ||= t; const f = Math.min(1, (t - t0) / long); lastY = from + (to - from) * (1 - (1 - f ** 1.35) ** 3); scrollTo({ top: lastY, behavior: 'instant' }); settling = f < 1 ? requestAnimationFrame(go) : 0; }; settling = requestAnimationFrame(go);
}
const rest = () => { clearTimeout(waiting); waiting = setTimeout(settle, went < 30 ? 500 : 'onscrollend' in window ? 70 : 170); }; // a small nudge waits longer, in case there's another coming
addEventListener('scroll', () => { if (settling) return; const d = scrollY - lastY; if (Math.abs(d) < 1) return; lastY = scrollY; if (Math.sign(d) !== way) went = 0; way = Math.sign(d); went += Math.abs(d); if (!('onscrollend' in window)) rest(); else clearTimeout(waiting); }, { passive: true });
addEventListener('scrollend', () => { if (!settling) rest(); });
for (const t of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(t, letGo, { passive: true });
for (const t of ['pointerup', 'keyup']) addEventListener(t, () => { if (settling) return; clearTimeout(waiting); waiting = setTimeout(settle, 500); }, { passive: true });
addEventListener('touchstart', () => { held = true; }, { passive: true }); for (const t of ['touchend', 'touchcancel']) addEventListener(t, e => { held = e.touches.length > 0; if (!held) rest(); }, { passive: true });
/* ---------- Putting it together ---------- */
/* The place name is as big as it can be: on one line or two, with its feet under the glass */
function fitPlace() {
  const f = $('.first'), n = $('.place'), c = f.querySelector('.cubes'), cs = getComputedStyle(f), wide = f.clientWidth - 2 * parseFloat(cs.paddingLeft), top = Math.max(...[...f.querySelectorAll('.say,.now')].map(e => boxOf(e).y + boxOf(e).h)) - boxOf(f).y;
  const first = c && c.querySelector('.cube > *'), phone = W < 620, room = c ? Math.min(...[...c.children].slice(0, phone ? 2 : 4).map(q => boxOf(q.firstElementChild).y - boxOf(q).y)) - (phone ? 2 : 8) : 0, edge = c ? boxOf(c).y - boxOf(f).y : f.clientHeight - 30, gapTop = phone ? 10 : 22;
  const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); x.font = '500 100px ' + getComputedStyle(n).fontFamily; const w = n.textContent.trim().split(/ +/), m = t => { // measured from the ink itself, because browsers disagree about the space beside a letter
    const q = x.measureText(t), c = x.canvas; c.width = Math.ceil(q.width) + 80; c.height = 10; c.height = 190; x.font = '500 100px ' + getComputedStyle(n).fontFamily; x.fillText(t, 40, 120); const d = x.getImageData(0, 0, c.width, 190).data; let l = c.width, r = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 90) { const k = (i >> 2) % c.width; if (k < l) l = k; if (k > r) r = k; }
    return { w: Math.max(1, r - l + 1) / 100, up: q.actualBoundingBoxAscent / 100, down: Math.max(0, q.actualBoundingBoxDescent) / 100, left: (40 - l) / 100 }; };
  let best = null; const tryRows = rows => { const q = rows.map(m), lead = .92, low = Math.max(.02, q.at(-1).down), tall = q[0].up + (rows.length - 1) * lead + low, sink = low + (phone ? .26 : W < 1080 ? .2 : low > .08 ? .13 : .2), free = edge - top - gapTop, most = Math.max(0, room), least = phone ? 23 : W < 1080 ? 26 : 38, fits = wide / Math.max(...q.map(v => v.w)); let s = Math.min(fits, free / (tall - (c ? sink : 0)), (free + Math.max(0, room)) / tall); let under = Math.min(sink * s, most); if (under - low * s < least) { s = Math.min(fits, Math.max(free / (tall - low), 0), (free + (W < 1080 ? 0 : most)) / tall); under = W < 1080 ? 0 : Math.min(low * s, most); } // too little under the glass would only get lost in its edge, so then the name stands on top
    if (!best || s > best.s * 1.12) best = { s, rows, q, lead, tall, floor: edge + (!c ? 0 : under > (phone ? 14 : 44) ? under : -4) }; };
  tryRows([w.join(' ')]); for (let i = 1; i < w.length; i++) tryRows([w.slice(0, i).join(' '), w.slice(i).join(' ')]);
  n.textContent = ''; best.rows.forEach((r, i) => n.append(i ? ' ' : '', el('span', '', r))); const s = best.s; n.style.fontSize = s + 'px';
  const mid = c ? best.floor - best.tall * s : Math.max(top + gapTop, (top + best.floor - best.tall * s) / 2); [...n.children].forEach((e, i) => { const up = x.measureText('x').fontBoundingBoxAscent / 100, dn = x.measureText('x').fontBoundingBoxDescent / 100; e.style.top = Math.max(top + gapTop, mid) + (best.q[0].up + i * best.lead - up) * s + 'px'; e.style.left = parseFloat(cs.paddingLeft) + best.q[i].left * s + 'px'; e.style.lineHeight = up + dn; });
}
const pane = (e, more = {}) => { const b = boxOf(e), m = Math.min(b.w, b.h); return { el: e, ...b, r: W < 620 ? Math.min(26, m / 2) : Math.min(44, m / 2), bevel: Math.min(W < 620 ? 24 : 40, m * .3), body: .5, zoom: .95, ...more }; };
function layout() {
  W = root.clientWidth; for (const e of page.querySelectorAll('.big')) { e.style.fontSize = ''; const k = e.parentElement.clientWidth - 2 * parseFloat(getComputedStyle(e.parentElement).paddingLeft); if (!e.closest('.pic') && e.scrollWidth > k + 1) e.style.fontSize = parseFloat(getComputedStyle(e).fontSize) * k / e.scrollWidth + 'px'; } YEAR.set(); fitPlace(); for (const e of live) e.set(); pin(); H = Math.ceil(page.offsetHeight); glass = [...page.querySelectorAll('.glass')].map(e => pane(e, e.matches('.pill') ? { body: .2, tint: inkset.pill } : e.matches('.tile') ? { body: .34, zoom: 1, r: W < 620 ? 20 : 26, bevel: W < 620 ? 14 : 18 } : {})); for (const e of live) glass.push(...e.glass()); if (inkset.stains) glass.filter(g => !g.lens && !g.el?.matches('.pill')).forEach((g, i) => { const r = g.el?.parentElement; g.tint = inkset.stains[(r?.tints?.[[...r.children].indexOf(g.el)] ?? i) % inkset.stains.length]; }); if (inkset.body != null) for (const g of glass) if (!g.lens) g.body = inkset.body;
  glass.push(...YEAR.glass());
}
const ALL = () => ({ x: 0, y: 0, w: W, h: H });
function ink() {
  if (!press.start()) return flat(); press.size(W, H); press.plates = null; const [a, b] = draw(ALL()); press.plate(0, a); press.plate(1, b); a.width = b.width = 0;
  Object.assign(lit, { x: aim.x, y: aim.y }); press.light = [lit.x, lit.y]; press.print(ALL()); press.show(ALL(), glass); root.classList.add('inked');
}
/* Print some of the page again, straight away or as it dries */
let drying = 0;
function again(els, slow) {
  if (!press.gl) return ink(); const q = els.filter(Boolean).map(boxOf), pad = 14, x = Math.max(0, Math.min(...q.map(b => b.x)) - pad), y = Math.max(0, Math.min(...q.map(b => b.y)) - pad), r = { x, y, w: Math.min(W, Math.max(...q.map(b => b.x + b.w)) + pad) - x, h: Math.min(H, Math.max(...q.map(b => b.y + b.h)) + pad) - y };
  const k = press.k, x2 = Math.min(press.w, Math.ceil((r.x + r.w) * k)), y2 = Math.min(press.h, Math.ceil((r.y + r.h) * k)); r.x = Math.floor(r.x * k) / k; r.y = Math.floor(r.y * k) / k; r.w = x2 / k - r.x; r.h = y2 / k - r.y;
  const [a, b] = draw(r); press.patch(0, a, r); press.patch(1, b, r); cancelAnimationFrame(drying); const step = f => { press.print(r, f); press.show(r, glass); }; if (!slow || calm.matches) return step(1);
  let t0 = 0; const go = t => { t0 ||= t; const f = Math.min(1, (t - t0) / 500); step(f); if (f < 1) drying = requestAnimationFrame(go); }; drying = requestAnimationFrame(go);
}
function turnTo(y, where) { const was = $(`.${where}`).getBoundingClientRect().top; if (where === 'map') mapYear = y; else { year = y; YEAR.forget(); } remake(); const e = $(`.${where}`); scrollBy({ top: e.getBoundingClientRect().top - was, behavior: 'instant' }); again([e], true); e.querySelector('.pill[aria-pressed=true]')?.focus({ preventScroll: true }); }

/* Light drifts part of the way towards the pointer, or with the scroll, then settles and stops drawing */
const aim = { x: 0, y: 0 }, lit = { x: 0, y: 0 }; let shining = 0, then = 0, mouse = null;
function shine(t) {
  if (!press.gl) return; const dx = aim.x - lit.x, dy = aim.y - lit.y, end = Math.hypot(dx, dy) < 2, e = end ? 1 : 1 - Math.exp(-Math.min(50, t - (then || t - 16)) / 240); then = end ? 0 : t; lit.x += dx * e; lit.y += dy * e; press.light = [lit.x, lit.y];
  const a = scrollY - 20, b = a + innerHeight + 40; for (const g of glass) if (g.y < b && g.y + g.h > a) press.show({ x: g.x - 2, y: g.y - 2, w: g.w + 4, h: g.h + 4 }, glass); shining = end ? 0 : requestAnimationFrame(shine);
}
const shine0 = () => num(config.shine) ?? .4; // how far of the way it goes, 0 to 1
const point = (x, y) => { if (calm.matches) return; const [a, b] = resting(); aim.x = a + (x - a) * shine0(); aim.y = b + (y - b) * shine0(); if (!shining) shining = requestAnimationFrame(shine); };
const resting = () => [W * .16 + scrollY * .2, scrollY - innerHeight * .25];
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse = [e.clientX, e.clientY]; point(mouse[0], mouse[1] + scrollY); } }, { passive: true });
addEventListener('scroll', () => mouse ? point(mouse[0], mouse[1] + scrollY) : point(...resting()), { passive: true });
document.documentElement.addEventListener('pointerleave', () => { mouse = null; point(...resting()); });

/* No WebGL: the same plates laid flat, with panes drawn in CSS */
function flat() {
  root.classList.add('flat'); root.classList.toggle('stained', !!inkset.stains); const x = canvas.getContext('2d'); if (!x) return; const k = press.k = Math.min(1.5, 8192 / H, Math.sqrt(12e6 / (W * H))), [a] = draw(ALL()); canvas.width = a.width; canvas.height = a.height; canvas.style.cssText = `width:${W}px;height:${H}px`; const c = inkset, P = rgb(c.paper); x.fillStyle = c.paper; x.fillRect(0, 0, a.width, a.height); x.globalCompositeOperation = 'multiply';
  [c.sky, c.sun, c.land].forEach((h, i) => { const t = document.createElement('canvas'); t.width = a.width; t.height = a.height; const y = t.getContext('2d'); y.drawImage(a, 0, 0); y.globalCompositeOperation = 'multiply'; y.fillStyle = only1(i, 1); y.fillRect(0, 0, t.width, t.height); const g = y.getImageData(0, 0, t.width, t.height), D = g.data, v = rgb(h).map((q, j) => Math.min(1, q / P[j]) * 255); for (let j = 0; j < D.length; j += 4) { D[j + 3] = D[j + i]; D[j] = v[0]; D[j + 1] = v[1]; D[j + 2] = v[2]; } y.globalCompositeOperation = 'source-over'; y.putImageData(g, 0, 0); x.drawImage(t, 0, 0); });
  for (const g of glass) { if (g.tint && !g.draw) { x.fillStyle = g.tint; x.beginPath(); x.roundRect(g.x * k, g.y * k, g.w * k, g.h * k, g.r * k); x.fill(); } g.flat?.(x, k); } x.globalCompositeOperation = 'source-over'; x.strokeStyle = c.ink; x.lineWidth = 3 * k; for (const g of glass) if (g.lens) { x.beginPath(); x.roundRect(g.x * k, g.y * k, g.w * k, g.h * k, g.r * k); x.stroke(); }
}
/* A sheet of grain for words when there's no shader to wear them */
function grain() { const c = document.createElement('canvas'); c.width = c.height = 180; const x = c.getContext('2d'), g = x.createImageData(180, 180); for (let i = 3; i < g.data.length; i += 4) g.data[i] = Math.random() < .13 ? 90 : 255; x.putImageData(g, 0, 0); root.style.setProperty('--grain', `url(${c.toDataURL()})`); }

function remake() {
  paints = []; live = []; page.textContent = ''; page.append(...[first(data), YEAR.make(), theMap(), shows('climbed') ? mountain(data) : null, numbers(data)].filter(Boolean)); const low = $('.numbers'); if (low && inkset.low?.[2]) paints.unshift(p => { const b = boxOf(low), [k, , t] = inkset.low; p.disc(INKS[k], W < 620 ? W * .9 : W * .5, b.y + b.h * .5, W < 620 ? W * .5 : W * .27, t); });
  foot(data); layout(); ink();
}

const json = u => fetch(u, { cache: 'no-cache' }).then(r => { if (!r.ok) throw Error(r.status); return r.json(); });
async function read() {
  try { const d = await json(SOURCE); if (!d || typeof d !== 'object') throw 0; data = d; } catch { if (!data.updatedAt) data = { failed: true }; }
  if (zoneOK(data.location?.timezone)) zone = data.location.timezone;
  years = readYears(data.years); for (const y of Object.keys(years)) if (+y < config.firstYear) delete years[y];
  if (!years[year]) year = years[today().slice(0, 4)] ? today().slice(0, 4) : Object.keys(years).at(-1) || null;
  const sum = new Map(); for (const y of Object.values(years)) for (const c of y.countries) sum.set(c.code, (sum.get(c.code) || 0) + c.days); faceOf = new Map([...sum].sort((a, b) => b[1] - a[1]).map(([c], i) => [c, i]));
}
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); press.gl = null; cancelAnimationFrame(shining); shining = 0; }); canvas.addEventListener('webglcontextrestored', () => ink());
async function start() {
  try { const c = await json(HOME + 'config.json'), hex = o => o && ['ink', 'sky', 'sun', 'land', 'glass', 'paper'].every(k => /^#[0-9a-f]{6}$/i.test(o[k])); if (!list(c.palettes).every(hex) || !list(c.palettes).length) delete c.palettes; Object.assign(config, c); } catch {}
  inkset = config.palettes[(+ask.get('palette') || +config.palette || 1) - 1] || config.palettes[0]; for (const k of ['ink', 'sky', 'sun', 'land', 'glass', 'paper']) root.style.setProperty('--' + k, inkset[k]); root.style.setProperty('--foot', `var(--${inkset.foot?.[0] || 'land'})`); $('meta[name=theme-color]').content = inkset.paper;
  if (config.title) document.title = config.title; if (config.description) $('meta[name=description]').content = config.description;
  grain(); await Promise.all([read(), ...['500 40px Sentient', '600 16px "Familjen Grotesk"'].map(f => document.fonts.load(f).catch(() => {}))]); W = root.clientWidth; [aim.x, aim.y] = resting(); remake(); await document.fonts.ready; if (page.querySelector('.place')) document.fonts.addEventListener('loadingdone', () => { layout(); ink(); });
  let w = root.clientWidth, h = innerHeight, wait = 0; addEventListener('resize', () => { pin(); clearTimeout(wait); wait = setTimeout(() => { if (root.clientWidth === w && Math.abs(innerHeight - h) < 140) return; w = root.clientWidth; h = innerHeight; layout(); ink(); }, 120); });
  setInterval(() => { if (document.hidden || data.sample) return; const s = $('.say'); if (!s) return; const f = flying(), set = (e, t) => { if (e && e.textContent !== t) { e.textContent = t; return true; } };
    if (started !== !!f) { started = !!f; return remake(); }
    if (!f) { if (set(s, s.textContent.replace(/\d\d:\d\d/, clock()))) again([s]); return; }
    const c = $('.left'), [a, , b] = c.children; if (set(a, span(f.left)) | set(b, `${span(f.gone)} flown`)) again([c]); }, 3e4); let started = !!flying();
  setInterval(async () => { if (document.hidden || data.sample) return; const was = JSON.stringify(data); await read(); if (JSON.stringify(data) !== was) remake(); }, 6e5);
}
start();
})();
