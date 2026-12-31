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
  name: '', title: '', description: '', homeUrl: '/', palette: 1, shine: .4, glassiness: 1.12, wordsOnGlass: 'clean', widgets: ['countries', 'cities'], yearLinks: 'query',
  palettes: [{"ink": "#1b1533", "paper": "#f7f5f1", "sky": "#ff8fb0", "sun": "#ffd23d", "land": "#6353dc", "glass": "#ffffff", "wash": [], "cloud": 0, "mark": "land", "stain": 0.95, "body": 0.15, "stains": ["#ff93b4", "#c9dc4f", "#8fd0ee", "#ffa95a", "#bba2f7", "#ffd84a"], "home": 0.4, "pill": "#ffd84a", "map": {"land": ["sun", 1], "route": "land", "port": "sky"}, "peak": {"far": ["sky", 0.35], "face": ["land", 0.45], "shade": ["land", 1]}, "foot": ["sky", "sun"], "tabs": ["sky", "land"]}],
  units: { distance: 'km', temperature: 'C' },
  cubes: ['flight', 'location', 'weather', 'steps', 'countries', 'cities', 'days', 'flights', 'music', 'films', 'meetings', 'writing', 'code', 'tabs', 'climbed', 'dictated', 'claude'],
  blogHosts: [], // where links to blog posts may go, such as "blog.example.com"
  /* The credits at the foot of the page. Each is shown only while its data is. Open-Meteo's licence needs its links kept.
     "profiles" in config.json points a credit at your own page instead, e.g. {"films": "https://letterboxd.com/you/"}. */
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
    { for: 'type', what: 'Type', links: [['Familjen Grotesk', 'https://fonts.google.com/specimen/Familjen+Grotesk']] },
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
const GLASS = NOISE + `uniform sampler2D print; uniform vec4 box; uniform vec3 tint, paper; uniform float radius, bevel, dpr, body, zoom, stain, much; uniform vec2 light;
float sd(vec2 q){ vec2 h = abs(q) - box.zw + radius; vec2 m = max(h, 0.); return pow(pow(m.x, 2.5) + pow(m.y, 2.5), .4) + min(max(h.x, h.y), 0.) - radius; }
vec3 see(vec2 s){ return texture2D(print, clamp(s, vec2(0.), size) / size).rgb; }
void main(){
  vec2 q = p - box.xy; float d = sd(q);
  if (d > 1.) discard;
  vec2 g = vec2(sd(q + vec2(.6, 0.)) - sd(q - vec2(.6, 0.)), sd(q + vec2(0., .6)) - sd(q - vec2(0., .6))); vec2 out2 = g / max(length(g), .001);
  float t = clamp(-d / bevel, 0., 1.), e = 1. - t, s = min(pow(e, 1.6) * pow(max(1. - pow(e, 2.6), .0006), 1./2.6 - 1.), 14.), rise = pow(max(1. - pow(e, 2.6), 0.), 1./2.6);
  float ti = atan(s), thick = bevel * (.55 + rise) * much;
  vec2 mid = box.xy + q * zoom; vec3 x;
  float r1 = thick * tan(ti - asin(sin(ti)/1.42)), r2 = thick * tan(ti - asin(sin(ti)/1.52)), r3 = thick * tan(ti - asin(sin(ti)/1.64));
  x.r = see(mid - out2*r1).r; x.g = see(mid - out2*r2).g; x.b = see(mid - out2*r3).b;
  x *= pow(tint, vec3(stain + 1.15*pow(e, 2.2)));                                   // more glass to get through at the edge, so more colour
  float low = smoothstep(-box.w*.35, box.w*.75, q.y); x = mix(x, min(paper*1.03, 1.), body * (.35 + .65*low) * t); // light pools towards the bottom
  vec2 l = normalize(light - box.xy + .01); vec3 n = normalize(vec3(out2 * s, 1.)), L = normalize(vec3(l * 1.1, .8)), L2 = normalize(vec3(-l * 1.1, .55));
  float grain = noise(p*1.35), shine = pow(max(dot(n, normalize(L + vec3(0,0,1))), 0.), 26.) * step(.001, e), back = pow(max(dot(n, normalize(L2 + vec3(0,0,1))), 0.), 46.);
  shine *= smoothstep(.0, .12, e); back *= smoothstep(.0, .12, e);
  float along = dot(out2, l), rim = smoothstep(2.6, .4, abs(d + 1.5));
  x += (shine*.44 + back*.22) * much * (.72 + .56*grain);                                  // the shine is grainy too
  x = mix(x, vec3(1.), min(1., rim * much) * (.32 + .56*pow(abs(along), 1.6)) * (.75 + .4*grain));
  x *= 1. + (grain - .5)*.07; x = mix(x, vec3(1.), step(.985, noise(p*.55 + 70.)) * .4 * t);  // and there are a few bubbles
  gl_FragColor = vec4(x, clamp(.5 - d*dpr, 0., 1.));
}`;
/* Pass three. Every word on the page, inked: worn at the edges, with gaps where the paper shows. Words on widgets can be left clean */
const WORDS = NOISE + `uniform sampler2D words; uniform vec3 k;
void main(){
  vec2 w = vec2(noise(p*.55 + 3.), noise(p*.55 + 43.)) - .5;
  vec4 s = texture2D(words, (p + w*.55) / size), v = texture2D(words, (p + w*.95) / size), c = texture2D(words, p / size); float clean = min(c.g, c.b); s.g -= min(s.g, s.b); v.b -= min(v.g, v.b); // words in both plates at once are the clean ones
  float g = noise(p*1.25 + 9.), f = noise(p*2.6 + 31.);
  float small = smoothstep(.3, .66, s.g + (g*.6 + f*.4 - .5) * 1.5 * s.g * (1. - s.g) * 2.), tooth = g*.6 + noise(p*.5 + 80.)*.4;
  small *= 1. - .62*smoothstep(.68, .8, tooth) - .16*f;
  float large = smoothstep(.36, .64, v.b + (g - .5) * 1.1 * v.b * (1. - v.b) * 2.); large *= (1. - .92*smoothstep(.73, .81, noise(p*.62 + 100.)*.7 + noise(p*1.5)*.3)) * (.9 + .1*f);
  gl_FragColor = vec4(k, max(clean, max(small, large)));
}`;
const press = {
  gl: null, light: [0, 0],
  start() {
    if (this.gl) return true;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: true }); if (!gl) return false;
    const vs = gl.createShader(gl.VERTEX_SHADER); gl.shaderSource(vs, VERT); gl.compileShader(vs);
    this.P = {}; for (const [n, src] of Object.entries({ print: PRINT, copy: COPY, glass: GLASS, joined: JOINED, words: WORDS })) {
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
    const u = this.use('glass', { up: -1, dpr: this.k, tint: rgb(inkset.glass), paper: rgb(inkset.paper), light: this.light, much: num(config.glassiness) ?? 1 });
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
    const countries = list(r.countries).map(c => ({ code: str(c.countryCode, 2).toUpperCase(), name: str(c.country, 60) || str(c.countryCode, 2), days: num(c.days) ?? 0, cities: list(c.cities).map(q => str(q, 60)).filter(Boolean) })).filter(c => codeOK(c.code) && c.days > 0).sort((a, b) => b.days - a.days);
    const days = Array.from({ length: total }, (_, i) => ({ date: iso(start + i * DAY), ahead: i >= elapsed }));
    for (const t of list(r.timeline)) if (isDay(t.from) && isDay(t.to) && codeOK(t.countryCode)) for (let i = Math.max(0, (at(t.from) - start) / DAY), end = Math.min(elapsed - 1, (at(t.to) - start) / DAY); i <= end; i++) { days[i].code = t.countryCode; days[i].city = str(t.city, 60); }
    out[y] = { days, total, elapsed, countries, known: num(r.daysKnown) ?? days.filter(q => q.code).length, daysAtSea: num(r.daysAtSea) ?? 0, timeline: list(r.timeline), flights: r.flights, totals: r.totals || {}, names: new Map(countries.map(c => [c.code, c.name])) };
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
  box(i, x, y, w, h, r, t) { if (!(w > 0 && h > 0)) return; const c = this.ink(i, t); c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); c.fill(); }
  disc(i, x, y, r, t) { if (!(r > 0)) return; const c = this.ink(i, t); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  fade(i, y1, y2, stops, w) { const c = this.ink(i), g = c.createLinearGradient(0, y1, 0, y2); for (const [a, t] of stops) g.addColorStop(a, only1(i, t)); c.fillStyle = g; c.fillRect(0, y1, w, y2 - y1); }
  bare(x, y, w, h, r) { if (!(w > 0 && h > 0)) return; const c = this.x; c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, r)); c.fill(); }
}
const wordsClean = () => (ask.get('words') || config.wordsOnGlass) !== 'textured';
/* Words go down where the browser put them: red under the glass, green small, blue big */
function type(p, R) {
  const clean = wordsClean();
  const x = p.x, w = document.createTreeWalker(base === sheet ? page : base, NodeFilter.SHOW_TEXT), o = base.getBoundingClientRect(), r = document.createRange();
  for (let n; n = w.nextNode();) {
    const e = n.parentElement; if (!n.data.trim() || e.closest('.sr,[hidden]')) continue; const b = boxOf(e); if (b.y > R.y + R.h || b.y + b.h < R.y || b.x > R.x + R.w) continue;
    const s = getComputedStyle(e), size = parseFloat(s.fontSize), link = e.closest('a'); x.font = `${s.fontWeight} ${size}px ${s.fontFamily}`; x.fillStyle = e.closest('.first .under') ? '#f00' : clean && e.closest('.tile,.cube') ? '#0ff' : size > 22 ? '#00f' : '#0f0';
    const up = x.measureText('x').fontBoundingBoxAscent;
    const put = (a, z) => { r.setStart(n, a); r.setEnd(n, z); const q = r.getClientRects(); if (!q.length) return; if (q.length > 1 && z - a > 1) { for (let i = a; i < z; i++) put(i, i + 1); return; } x.fillText(n.data.slice(a, z), q[0].left - o.left, q[0].top - o.top + up); if (link) x.fillRect(q[0].left - o.left, q[0].top - o.top + up + size * .17, q[0].width, Math.max(1.5, size * .085)); };
    for (const m of n.data.matchAll(/\S+/g)) put(m.index, m.index + m[0].length);
  }
}
/* Flat tints of the dark ink, laid on top of the glass with the words */
let tops = []; const tint = x => (a, b, w, h, r, t) => { const v = Math.round(255 * t); x.fillStyle = `rgb(0,${v},${v})`; x.beginPath(); x.roundRect(a, b, w, h, r); x.fill(); };
const draw = r => { const a = new Plate(r, press.k), b = new Plate(r, press.k); for (const f of paints) f(a); b.x.globalCompositeOperation = 'lighter'; for (const f of tops) f(tint(b.x)); type(b, r); return [a.c, b.c]; };


/* ---------- First screen ---------- */
/* A label, the number, and one short line */
const cube = (id, label, big, line, unit) => el('section', 'cube glass ' + id, el('p', 'label', label), el('p', 'big', big, unit ? ' ' : null, unit ? el('span', 'unit', unit) : null), el('p', 'line', line));
const weatherNow = d => { const T = d.weather; return shows('weather') && num(T?.tempC) !== null && !flying() && d.location && !old(dayOf(d.updatedAt)) && !old(dayOf(d.location.updatedAt)) ? T : null; };
const track = d => { const M = d.music; return shows('music') && str(M?.track, 120) ? { ...M, title: str(M.track, 120), by: str(M.artist, 100), ...(M.nowPlaying === true && !old(dayOf(d.updatedAt)) ? { lead: 'Playing now' } : { lead: 'Last played' }), href: safe(M.url, 'music') } : null; };
const stepsNow = d => { const S = d.steps, n = num(S?.today); return shows('steps') && n !== null ? { n, ref: dayOf(S.asOf) || today() } : null; };
function first(d) {
  const up = flying(), L = shows('location') ? d.location : null, city = str(L?.city, 60), country = str(L?.country, 60), T = weatherNow(d), S = stepsNow(d), M = track(d);
  const hi = config.name ? `Hiya, I'm ${config.name}` : 'Hiya', late = L && isDay(L.updatedAt) && old(L.updatedAt), time = zoneOK(L?.timezone) && !late;
  let say = hi + '.', place = 'Now', cubes = [];
  if (up) { const F = up.F, a = str(F.fromCity, 50) || str(F.from, 4), b = str(F.toCity, 50) || str(F.to, 4); say = `${hi}, and I'm in the air${a && b ? ', going from' : '.'}`; place = a && b ? `${a} to\u00a0${b}` : 'Flying'; }
  else if (city || country) { place = city || country; const where = city && country && country !== city ? the(country) : ''; say = late ? `${hi}. On ${niceDay(L.updatedAt)} I was in` : time ? `${hi}. It's ${clock()}${where ? ` in ${where}` : ''} and I'm in` : `${hi}, and I'm in`; }
  if (up) {
    const F = up.F, who = [str(F.airline, 60), str(F.number, 12)].filter(Boolean).join(' '), what = str(F.aircraft, 60);
    cubes.push(cube('left', 'To go', span(up.left), `${span(up.gone)} flown`)); if (who || num(F.distanceKm)) { const [n, u] = num(F.distanceKm) ? split(dist(F.distanceKm)) : [str(F.number, 12)]; cubes.push(cube('plane', who || 'Distance', n, what, u)); }
  }
  if (T) cubes.push(cube('sky', str(T.summary, 60) || 'Weather', `${deg(T.tempC)}°`, num(T.highC) !== null && num(T.lowC) !== null ? `${deg(T.highC)}° high, ${deg(T.lowC)}° low` : ''));
  const y = today().slice(0, 4), Y = years[y], C = Y?.countries.find(c => c.code === L?.countryCode);
  if (shows('days') && C && !late) cubes.push(cube('here', C.name, n0(C.days), 'this year', C.days === 1 ? 'day' : 'days'));
  if (S) cubes.push(cube('walked', 'Steps', n0(S.n), S.ref === today() ? 'today' : `on ${niceDay(S.ref)}`));
  if (M) cubes.push(cube(M.title.length > 24 ? 'song long' : 'song', M.lead, linked(M.title.length > 64 ? M.title.slice(0, 62).replace(/\s+\S*$/, '') + '…' : M.title, M.href), M.by));
  cubes = cubes.slice(0, 4);
  const h1 = el('h1', '', el('span', 'say', say + ' '), el('span', 'place under', place)), e = el('section', 'first', h1); if (d.failed) e.append(el('p', 'now', "The latest isn't loading. Try again in a bit."));
  else if (year) { const a = el('a', '', 'Scroll down for my year in data'); a.href = '#data'; a.addEventListener('click', q => { const t = $('#data'); if (!t) return; q.preventDefault(); t.scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth' }); t.focus({ preventScroll: true }); }); e.append(el('p', 'now', a)); }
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

/* ---------- The widgets. How to write one is at the top of widgets/travel.js ---------- */
const chip = (p, x, y, w, h, t = 1, i = markInk()) => { const r = Math.min(w, h) * .27; p.bare(x, y, w, h, r); p.box(i, x, y, w, h, r, t); }; // cut out of whatever's under it, so its ink stays clean
const split = s => { const i = s.lastIndexOf(' '); return [s.slice(0, i), s.slice(i + 1)]; };
/* What every widget says: a plain label, the number with its unit, and at most one short line. */
const stat = (label, n, line, unit) => el('div', 'stat', el('p', 'label', label), el('p', 'value', el('span', 'big', String(n)), unit ? ' ' : null, unit ? el('span', 'unit', unit) : null), line ? el('p', 'line', line) : null);
const specs = [], suppliers = [];
const now = {
  widget: s => { specs.push(s); }, widgets: f => { suppliers.push(f); },
  el, str, num, list, n0, n1, many, the, and, isDay, niceDay, inUTC, today, span, dist, split, safe, linked, stat, old, dayOf, config,
  SKY, SUN, LAND, INKS, cellsOf: n => cellsOf(n || columnsNow()), chip, halftone, photo: src => { photo(src); return art.get(src); }, boxOf, get mark() { return markInk(); }, get inks() { return inkset; }, get years() { return years; },
};
/* What a widget is told about the year that's been picked, and about itself */
function context(more = {}) {
  const Y = years[year] || null, current = year === today().slice(0, 4), live = !asked;
  return {
    data, year, Y, current, live, totals: Y?.totals || {}, flights: Y?.flights || null, phone: W < 620,
    ...more,
  };
}
const WIDE = 1120, columnsNow = () => { const w = root.clientWidth; return w < 740 ? 2 : w < 940 ? 4 : w < WIDE ? 6 : 8; };
/* On a wide screen the grid is this many rows at most, so all of it is on screen at once */
const rowsOf = cols => root.clientWidth < WIDE ? Infinity : cols / 2;
/* The cells, in pixels: square, but on a wide screen taller or shorter than that to fill the window. room is what's kept clear above and below the grid, and type is the size of the words */
function cellsOf(cols) {
  const w = root.clientWidth, edge = w < 620 ? 16 : w < 1280 ? 32 : 40, gap = w < 620 ? 10 : 12, rows = rowsOf(cols), cell = Math.floor((w - 2 * edge - (cols - 1) * gap) / cols * 64) / 64, room = rows > 99 ? edge : Math.max(20, Math.min(40, Math.round(innerHeight * .04)));
  const row = rows > 99 || solo ? cell : Math.max(cell * .8, Math.min(cell * (cols > 4 ? 1.26 : 1), Math.floor((innerHeight - (asked ? 76 + room * .8 : 2 * room) - (rows - 1) * gap) / rows))), least = Math.min(cell, row);
  return { cell, row, gap, room, type: least > 230 ? 'roomy' : least < 148 ? 'tiny' : least < 176 ? 'tight' : '' };
}
/* '2x1' is two cells wide and one high. 'fullx2' is as wide as the grid and two high; '4x1' is for a strip that leaves room beside it */
const sizeOf = (z, cols) => { const m = /^([1-7]|full)x([1-6])$/.exec(z); if (!m || (m[1] !== 'full' && (+m[2] > 2 || +m[1] > cols))) return null; return [m[1] === 'full' ? cols : +m[1], +m[2]]; };
const sizesOf = (s, cols) => Array.isArray(s.sizes) ? s.sizes : s.sizes?.[cols] || s.sizes?.any || ['1x1', '2x1'];
/* Fit widgets into whole rows with no holes. It fills the first empty cell each time, trying the next few widgets at each of their sizes,
   and keeps the cheapest way there: widgets near their place in the order, at the sizes they like best, and in no more than so many rows if there's a limit. Null if nothing fits exactly. */
function pack(items, cols, spare = false, most = Infinity) {
  const full = (1 << cols) - 1, LOOK = 5, N = items.length;
  const options = items.map(({ s }) => { const own = sizesOf(s, cols), wide = own.some(z => z.startsWith('full')); return [...new Set(spare && !wide ? [...own, '1x1', '2x1'] : own)].filter(z => sizeOf(z, cols)).map(z => [...sizeOf(z, cols), z, own.includes(z) ? own.indexOf(z) * 1.4 : 9]); });
  let states = new Map([['0', { a: 0, b: 0, base: 0, mask: 0, row: 0, cost: 0 }]]);
  for (let n = 0; n < N; n++) {
    const next = new Map();
    for (const q of states.values()) {
      let x = 0; while (q.a >> x & 1) x++;
      for (let j = 0, skipped = 0; j < LOOK && q.base + j < N; j++) {
        if (q.mask >> j & 1) continue;
        for (const [w, h, size, dear] of options[q.base + j]) {
          const bits = ((1 << w) - 1) << x, whole = w === cols; if (x + w > cols || q.a & bits || (h > 1 && q.b & bits)) continue;
          let a = whole ? 0 : q.a | bits, b = whole ? 0 : h > 1 ? q.b | bits : q.b, row = q.row + (whole ? h : 0), base = q.base, mask = q.mask | 1 << j; while (mask & 1) { mask >>= 1; base++; } while (a === full) { a = b; b = 0; row++; } if (row + (b ? 2 : a ? 1 : 0) > most) continue;
          const cost = q.cost + dear + skipped * 1.6 + (most < 99 ? 0 : w * h * .5), key = `${a},${b},${base},${mask},${most < 99 ? row : 0}`, had = next.get(key);
          if (!had || had.cost > cost) next.set(key, { a, b, base, mask, row, cost, size, at: [q.row, x], i: q.base + j, was: q });
        }
        skipped++;
      }
    }
    states = next.size > 1500 ? new Map([...next].sort((p, q) => p[1].cost - q[1].cost).slice(0, 1500)) : next; if (!states.size) return null;
  }
  const end = [...states.values()].filter(q => !q.a && !q.b).sort((p, q) => p.cost - q.cost + (most < 99 && N > 5 ? (q.row - p.row) * 4 : 0))[0]; if (!end) return null;
  const out = []; for (let q = end; q.was; q = q.was) out.unshift({ ...items[q.i], size: q.size, row: q.at[0] + 1, col: q.at[1] + 1 }); return { cols, out };
}
/* Whatever's there always packs. If a widget's own sizes can't, others are allowed; and one or two alone take fewer columns.
   A year that's hardly begun has few widgets, so they get fewer, larger cells rather than a row of small ones */
function packed(items, cols) {
  const n = items.length, few = cols > 6 && n < 12 ? 6 : cols; for (let c = few > 4 && n < 6 ? 4 : few; c && n; c--) { const most = rowsOf(c), q = (most < 99 && c % 2 === 0 && (pack(items, c, false, most) || pack(items, c, true, most))) || pack(items, c) || pack(items, c, true); if (q) return q; } return null;
}
/* Every widget with something to say about this year, in the order config.json gives. "country-*" there stands for any id that starts that way */
const placeOf = (id, order = list(config.widgets)) => order.findIndex(o => o === id || (o.endsWith('*') && id.startsWith(o.slice(0, -1))));
const everyWidget = c => { const all = [...specs]; for (const f of suppliers) try { all.push(...list(f(c))); } catch (e) { console.error('widgets', e); } return all; };
const nothing = v => v === null || v === undefined || v === false;
const readOne = (s, c) => { try { return s.read(c); } catch (e) { console.error(s.id, e); return null; } };
function present() {
  const c = context(), rank = s => { const i = placeOf(s.id); return i < 0 ? 999 : i; };
  return everyWidget(c).filter(s => !s.shows || shows(s.shows)).map((s, i) => ({ s, v: readOne(s, c), i })).filter(q => !nothing(q.v)).sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i);
}
const tileR = () => W < 620 ? 20 : 26;
function widget({ s, v, size, row, col }, cols) {
  const [w, h] = sizeOf(size, cols), e = el('div', `tile glass w-${s.id}${s.class ? ' ' + s.class : ''}`), mine = [];
  try { const inside = s.draw(v, context({ size, w, h, cols, paint: f => mine.push(f), over: f => tops.push(put => f(put, boxOf(e))), glass: f => { e.shape = f; e.classList.add('shaped'); } })); if (!inside) return null; e.append(...[inside].flat().filter(Boolean)); } catch (x) { console.error(s.id, x); return null; }
  e.dataset.size = size; e.style.gridArea = `${row || 'auto'} / ${col || 'auto'} / span ${h} / span ${w}`; e.stain = s.stain; e.keep = s.keep === true;
  if (mine.length) paints.push(p => { const q = boxOf(e), x = p.x; x.save(); x.beginPath(); x.roundRect(q.x, q.y, q.w, q.h, tileR()); x.clip(); for (const f of mine) { x.save(); try { f(p, q); } catch (z) { console.error(s.id, z); } x.restore(); } x.restore(); });
  return e;
}
/* Everything about the year, in one grid. At home it's only the squares, and the heading is there to be read aloud */
function theGrid() {
  const q = packed(present(), columnsNow()); if (!q && !asked) return null; const e = el('section', 'numbers', asked ? el('div', 'top', el('h1', '', `Here's my ${year} in data`), otherYears()) : el('h2', 'sr', `My ${year} in data`)); e.id = 'data'; e.tabIndex = -1;
  if (q) { const g = el('div', 'grid', ...q.out.map(t => widget(t, q.cols))); g.style.setProperty('--c', q.cols); e.append(g); } return e;
}
/* ?widget=steps shows one widget by itself at each of its sizes, and again for each of its test cases */
const solo = ask.get('widget');
function alone() {
  const cols = columnsNow(), ids = solo.split(','), c = context(), all = everyWidget(c), picked = solo === 'all' ? all : all.filter(s => ids.includes(s.id)); if (!picked.length) page.append(el('p', 'plain', `There's no widget called ${solo}. There is: ${all.map(s => s.id).join(', ')}`));
  for (const s of picked) for (const [name, v] of [['', readOne(s, c)], ...Object.entries(s.cases || {})]) {
    const g = el('div', 'grid', ...(nothing(v) ? [] : [...new Set(sizesOf(s, cols))].map(size => widget({ s, v, size }, cols)))); g.style.setProperty('--c', cols);
    page.append(el('section', 'numbers alone', el('p', '', `${s.id}${name ? ', ' + name : ''}, ${year}${nothing(v) ? ': nothing to show' : ''}`), g));
  }
}
/* In a preview, say so if any words reach past their widget, or right up to its edge */
function clipped() {
  const bad = []; for (const t of page.querySelectorAll('.tile')) { const b = t.getBoundingClientRect(), w = document.createTreeWalker(t, NodeFilter.SHOW_TEXT), r = document.createRange(); for (let n; n = w.nextNode();) { if (!n.data.trim() || n.parentElement.closest('.sr')) continue; r.selectNodeContents(n); for (const q of r.getClientRects()) if (q.width && (q.left < b.left + 8 || q.right > b.right - 8 || q.top < b.top + 4 || q.bottom > b.bottom - 4)) { bad.push(`${t.className.match(/w-(\S+)/)[1]} ${t.dataset.size}: ${n.data.trim().slice(0, 30)}`); break; } } }
  root.dataset.clipped = bad.length; if (bad.length) console.warn('Words too near an edge:\n' + bad.join('\n')); return bad;
}
/* Glass in one piece made of several blocks, each with its own colour. blocks and joins are boxes in the widget's own pixels; joins have no colour. */
const JOINED = NOISE + `uniform sampler2D print; uniform vec4 box; uniform vec4 at[40]; uniform vec4 dye[40]; uniform float count, bevel, dpr, body, stain, much, soft; uniform vec3 paper; uniform vec2 light;
float one(vec2 q, vec4 b, float r){ vec2 h = abs(q - b.xy) - b.zw + r; vec2 m = max(h, 0.); return (m.x > 0. && m.y > 0. ? pow(pow(m.x, 2.5) + pow(m.y, 2.5), .4) : max(m.x, m.y)) + min(max(h.x, h.y), 0.) - r; }
float sd(vec2 q){ float d = 1e4; for (int i = 0; i < 40; i++) { if (float(i) >= count) break; vec4 b = at[i]; if (abs(q.x - b.x) > b.z + 30. || abs(q.y - b.y) > b.w + 30.) continue; float v = one(q, b, dye[i].a), k = max(soft - abs(d - v), 0.) / soft; d = min(d, v) - k*k*soft*.25; } return d; }
vec3 see(vec2 s){ return texture2D(print, clamp(s, vec2(0.), size) / size).rgb; }
void main(){
  vec2 q = p - box.xy; float d = sd(q); if (d > 1.) discard;
  vec3 tint = vec3(0.); float sum = 0., slim = 0.; for (int i = 0; i < 40; i++) { if (float(i) >= count) break; if (dye[i].r < 0.) continue; float v = max(one(q, at[i], min(dye[i].a, 4.)), 0.), w = 1. / (.02 + v*v*v); tint += dye[i].rgb * w; slim += min(at[i].z, at[i].w) * w; sum += w; } tint /= max(sum, 1e-6); float bev = min(bevel, slim / max(sum, 1e-6) * .46); // a narrow block has a narrow edge, so that there's still a flat middle to see through
  vec2 g = vec2(sd(q + vec2(.6, 0.)) - sd(q - vec2(.6, 0.)), sd(q + vec2(0., .6)) - sd(q - vec2(0., .6))) / 1.2; float steep = smoothstep(.0, .6, length(g)); vec2 out2 = g / max(length(g), .001);
  float t = clamp(-d / bev, 0., 1.), e = (1. - t) * steep, s = min(pow(e, 1.6) * pow(max(1. - pow(e, 2.6), .0006), 1./2.6 - 1.), 14.), rise = pow(max(1. - pow(e, 2.6), 0.), 1./2.6);
  float ti = atan(s), thick = bev * (.55 + rise) * much; vec3 x;
  float r1 = thick * tan(ti - asin(sin(ti)/1.42)), r2 = thick * tan(ti - asin(sin(ti)/1.52)), r3 = thick * tan(ti - asin(sin(ti)/1.64));
  x.r = see(p - out2*r1).r; x.g = see(p - out2*r2).g; x.b = see(p - out2*r3).b;
  x *= pow(tint, vec3(stain + 1.15*pow(e, 2.2))); x = mix(x, min(paper*1.03, 1.), body * (.35 + .65*smoothstep(.1, .95, q.y / box.w)) * t);
  vec2 l = normalize(light - box.xy - box.zw*.5 + .01); vec3 n = normalize(vec3(out2 * s, 1.)), L = normalize(vec3(l * 1.1, .8)), L2 = normalize(vec3(-l * 1.1, .55));
  float grain = noise(p*1.35), shine = pow(max(dot(n, normalize(L + vec3(0,0,1))), 0.), 26.) * smoothstep(.0, .12, e), back = pow(max(dot(n, normalize(L2 + vec3(0,0,1))), 0.), 46.) * smoothstep(.0, .12, e);
  float along = dot(out2, l), rim = smoothstep(2.6, .4, abs(d + 1.5));
  x += (shine*.44 + back*.22) * much * (.72 + .56*grain); x = mix(x, vec3(1.), min(1., rim * much) * (.32 + .56*pow(abs(along), 1.6)) * (.75 + .4*grain));
  x *= 1. + (grain - .5)*.07; x = mix(x, vec3(1.), step(.985, noise(p*.55 + 70.)) * .4 * t);
  gl_FragColor = vec4(x, clamp(.5 - d*dpr, 0., 1.));
}`;
const stainOf = t => typeof t === 'string' && /^#[0-9a-f]{6}$/i.test(t) ? t : inkset.stains && Number.isInteger(t) ? inkset.stains[t % inkset.stains.length] : inkset.glass;
function joined(e, g) {
  /* Each piece holds up to 40 blocks and joins, which is all the shader can take. A widget can be several pieces, such as one for each row */
  const { blocks = [], joins = [], pieces, bevel, soft = 8 } = e.shape({ x: 0, y: 0, w: g.w, h: g.h, r: tileR() }) || {}, R = b => Math.max(1, Math.min(b.r ?? 1e3, b.w / 2, b.h / 2)); if (bevel) g.bevel = bevel;
  const parts = (pieces || [{ blocks, joins }]).map(q => { const every = [...list(q.blocks).map(b => ({ ...b, tint: stainOf(b.tint) })), ...list(q.joins).map(b => ({ ...b, tint: null }))].filter(b => b.w > 0 && b.h > 0); if (every.length > 40) console.warn(`${e.className}: ${every.length} blocks and joins in one piece of glass, and only 40 are drawn`); return every.slice(0, 40); }).filter(q => q.length), all = parts.flat();
  const sent = parts.map(q => { const at = new Float32Array(160), dye = new Float32Array(160); q.forEach((b, i) => { at.set([b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2], i * 4); dye.set([...(b.tint ? rgb(b.tint) : [-1, -1, -1]), R(b)], i * 4); }); return { at, dye, count: q.length, top: Math.min(...q.map(b => b.y)) - 2, foot: Math.max(...q.map(b => b.y + b.h)) + 2 }; });
  g.draw = () => { const gl = press.gl, u = press.use('joined', { up: -1, dpr: press.k, paper: rgb(inkset.paper), light: press.light, much: num(config.glassiness) ?? 1, body: inkset.body ?? .3, stain: inkset.stain ?? .16, bevel: g.bevel, count: 0, soft, box: [g.x, g.y, g.w, g.h] }); for (const q of sent) { gl.uniform1f(u.count, q.count); gl.uniform4fv(u['at[0]'], q.at); gl.uniform4fv(u['dye[0]'], q.dye); press.quad(u, g.x, g.y + q.top, g.w, q.foot - q.top); } };
  g.flat = (x, k) => { x.save(); const c = document.createElement('canvas'); c.width = Math.ceil(g.w * k); c.height = Math.ceil(g.h * k); const y = c.getContext('2d'), fill = (b, f) => { y.fillStyle = f; y.beginPath(); y.roundRect(b.x, b.y, b.w, b.h, R(b)); y.fill(); }; y.scale(k, k); for (const b of all) if (!b.tint) { const l = y.createLinearGradient(b.x, 0, b.x + b.w, 0); for (const o of all) if (o.tint) for (const m of [o.x + 1, o.x + o.w - 1]) { const f = (m - b.x) / b.w; if (f >= 0 && f <= 1) l.addColorStop(f, o.tint); } fill(b, l); } for (const b of all) if (b.tint) fill(b, b.tint); x.globalCompositeOperation = 'multiply'; x.drawImage(c, g.x * k, g.y * k); x.restore(); };
  return g;
}
/* Covers and posters go through the same halftone as everything else. They have to allow it (CORS); if not, they're left out. */
function photo(src) { if (art.has(src)) return; art.set(src, null); const im = new Image(); im.crossOrigin = 'anonymous'; im.referrerPolicy = 'no-referrer'; im.onload = () => { art.set(src, im); remake(); }; im.src = src; }
function halftone(p, im, q, r) {
  const n = 160, c = document.createElement('canvas'); c.width = n; c.height = Math.round(n * q.h / q.w); const x = c.getContext('2d'), k = Math.max(n / im.width, c.height / im.height); x.drawImage(im, (n - im.width * k) / 2, (c.height - im.height * k) / 2, im.width * k, im.height * k);
  let g; try { g = x.getImageData(0, 0, n, c.height); } catch { return; } const v = []; for (let i = 0; i < g.data.length; i += 4) v.push(g.data[i] * .3 + g.data[i + 1] * .59 + g.data[i + 2] * .11); const s = v.slice().sort((a, b) => a - b), lo = s[Math.floor(s.length * .04)], hi = Math.max(lo + 30, s[Math.floor(s.length * .96)]);
  v.forEach((t, i) => { g.data[i * 4] = 255 * Math.max(0, Math.min(1, 1 - (t - lo) / (hi - lo))); g.data[i * 4 + 1] = 255; g.data[i * 4 + 2] = g.data[i * 4]; g.data[i * 4 + 3] = 255; }); x.putImageData(g, 0, 0);
  p.bare(q.x, q.y, q.w, q.h, r); const z = p.x; z.save(); z.beginPath(); z.roundRect(q.x, q.y, q.w, q.h, r); z.clip(); z.globalCompositeOperation = 'source-over'; z.drawImage(c, q.x, q.y, q.w, q.h); z.restore();
}
/* Two kinds of page. The usual one has where I am now and this year so far. /2026, or any other year at the end of the address, is that year by itself, with nothing that's
   only true right now. On a server that can't send /2026 here, ?year=2026 does the same. */
const LAST = location.pathname.split('/').filter(Boolean).at(-1) || '', asked = /^20\d\d$/.test(ask.get('year')) ? ask.get('year') : /^20\d\d$/.test(LAST) ? LAST : null;
/* This year, or until it has any data the last one that does */
const thisYear = () => { const t = today().slice(0, 4), all = Object.keys(years); return years[t] ? t : all.filter(y => y < t).at(-1) || all[0] || null; };
/* Home is wherever this page is, less any year at the end of the address: / on one site, /now/ on another. With "yearLinks" set to "path" in config.json a year is at
   /2026 or /now/2026, which the server has to send here; otherwise it's at ?year=2026, which works anywhere. Previews always use that */
const HERE = location.pathname.replace(/(^|\/)index\.html$/, '$1').replace(/\/20\d\d\/?$/, '/').replace(/\/*$/, '/');
function addressOf(y) {
  const u = new URL(HERE, location.origin); if (sample !== null) for (const [k, v] of ask) if (k !== 'year') u.searchParams.set(k, v);
  if (y && config.yearLinks === 'path' && sample === null) u.pathname += y; else if (y) u.searchParams.set('year', y); return u.href;
}
/* The way to the years that are over is in the foot, and on their own pages it's at the top, with the way back to now */
const pastYears = () => Object.keys(years).filter(y => y !== year && y < thisYear() && years[y].elapsed);
function otherYears() {
  const to = (text, y) => { const a = el('a', '', text); a.href = addressOf(y); return a; }, n = el('nav', 'years', ...pastYears().map(y => to(y, y)), to('Now')); n.setAttribute('aria-label', 'Other years'); return n;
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
/* Every route is drawn as one arc with a single peak. It rises as far as the real one does on the same map, but never much more than a quarter
   of its length: near the pole a flat map stretches the real one into a box. Short hops get a little lift, so that they belong with the rest. */
function arc(pts) {
  const [a, b] = [pts[0], pts.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 1e-6) return [a, b];
  let up = 0; for (const p of pts) { const d = ((p[1] - a[1]) * dx - (p[0] - a[0]) * dy) / L / L; if (Math.abs(d) > Math.abs(up)) up = d; }
  const most = .24, r = Math.abs(up), lift = Math.max(.09, r < most ? r : most + .06 * (1 - Math.exp((most - r) / .06))) * (r > .01 ? Math.sign(up) : Math.sign(dx || 1) * (a[1] + b[1] < 0 ? -1 : 1)), cx = (a[0] + b[0]) / 2 - dy * lift * 2, cy = (a[1] + b[1]) / 2 + dx * lift * 2, out = [];
  for (let i = 0; i <= 64; i++) { const t = i / 64, u = 1 - t; out.push([u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]]); } return out;
}
const flatY = (lat, k = .8) => Math.log(Math.tan(Math.PI / 4 + k * lat * RAD / 2)) / k / RAD, flatLat = (y, k = .8) => (2 * Math.atan(Math.exp(y * k * RAD)) - Math.PI / 2) / k / RAD;
function readRoutes(F) {
  const ports = new Map(), ways = new Map(), ok = (a, o) => num(a) !== null && num(o) !== null && Math.abs(a) <= 85 && Math.abs(o) <= 180;
  for (const r of list(F?.routes).slice(0, 400)) { const a = code(r.from), b = code(r.to), n = Math.min(999, Math.max(1, Math.round(num(r.count) ?? 1))); if (!a || !b || a === b || !ok(r.fromLat, r.fromLon) || !ok(r.toLat, r.toLon)) continue;
    for (const [c, city, lat, lon] of [[a, r.fromCity, r.fromLat, r.fromLon], [b, r.toCity, r.toLat, r.toLon]]) { const p = ports.get(c) || { code: c, city: str(city, 50) || c, lat, lon, n: 0 }; p.n += n; ports.set(c, p); }
    const k = [a, b].sort().join(), w = ways.get(k) || { a, b, n: 0 }; w.n += n; ways.set(k, w); } // there and back is one line, drawn heavier
  for (const w of ways.values()) { const a = ports.get(w.a), b = ports.get(w.b); w.real = greatCircle([a.lat, a.lon], [b.lat, b.lon]); w.line = arc(w.real.map(([y, x]) => [x, flatY(y)])).map(([x, y]) => [flatLat(y), x]); }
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
  const mean = [0, 0, 0]; for (const [y, x] of ways.flatMap(w => w.real)) { mean[0] += Math.cos(y * RAD) * Math.cos(x * RAD); mean[1] += Math.cos(y * RAD) * Math.sin(x * RAD); mean[2] += Math.sin(y * RAD); }
  const long = Math.hypot(...mean) || 1, far = Math.min(1, ...ways.flatMap(w => w.real).map(([y, x]) => (Math.cos(y * RAD) * Math.cos(x * RAD) * mean[0] + Math.cos(y * RAD) * Math.sin(x * RAD) * mean[1] + Math.sin(y * RAD) * mean[2]) / long)); // -1 is the far side of the world, which a round map pulls out of shape
  if (narrow && pts.length && east - west > 100 && far > -.6) {
    const v = mean, la = Math.atan2(v[2], Math.hypot(v[0], v[1])), lo = Math.atan2(v[1], v[0]);
    const put = (a, o) => { a *= RAD; o = o * RAD - lo; const c = Math.acos(Math.max(-1, Math.min(1, Math.sin(la) * Math.sin(a) + Math.cos(la) * Math.cos(a) * Math.cos(o)))), k = c < 1e-6 ? 1 : c / Math.sin(Math.max(1e-3, c)); return [k * Math.cos(a) * Math.sin(o), -k * (Math.cos(la) * Math.sin(a) - Math.sin(la) * Math.cos(a) * Math.cos(o))]; };
    const paths = new Map(ways.map(w => [w, arc(w.real.map(p => put(...p)))])), q = [...paths.values()].flat(), x1 = Math.min(...q.map(p => p[0])), x2 = Math.max(...q.map(p => p[0])), y1 = Math.min(...q.map(p => p[1])), y2 = Math.max(...q.map(p => p[1])), z = Math.min(w / (x2 - x1), h / (y2 - y1));
    const set = ([x, y]) => [X0 + (x - (x1 + x2) / 2) * z, Y0 + (y - (y1 + y2) / 2) * z]; return { turns: [0], at: (a, o) => set(put(a, o)), near: o => o, path: w => paths.get(w).map(set) };
  }
  const k = north > 66 || south < -50 || east - west > 150 ? .8 : 1, Y = lat => flatY(lat, k), z = !pts.length ? b.w / 360 : Math.min((whole ? b.w : w) / Math.max(east - west, 26), h / Math.max(Y(north) - Y(south), 15)), cx = turnOf((west + east) / 2), cy = (Y(south) + Y(north)) / 2, mid = whole ? b.x + b.w / 2 : X0;
  const at = (a, o) => [mid + (o - cx) * z, Y0 - (Y(Math.max(-84, a)) - cy) * z]; return { turns: [-360, 0, 360], at, near: o => cx + turnOf(o - cx), path: (w, turn) => w.line.map(([a, o]) => at(a, o + turn)) };
}
function theMap() {
  const Y = years[year]; if (!Y || !shows('flights') || !Array.isArray(Y.flights?.routes) || !Object.values(years).some(y => list(y.flights?.routes).length)) return null;
  const F = Y.flights, R = readRoutes(F), done = Y.elapsed >= Y.total, n = num(F.count) ?? R.ways.reduce((s, w) => s + w.n, 0), e = el('section', 'map'), m = el('div', 'chartmap'), tags = [];
  e.append(el('div', asked ? 'top' : 'sr', el('h2', '', n ? 'Where I flew' : done ? 'No flights' : 'No flights yet')), m);
  if (R.ways.length) { const ul = el('ul', 'sr'); for (const w of [...R.ways].reverse()) { const c = q => R.ports.find(p => p.code === q).city; ul.append(el('li', '', `${c(w.a)} and ${c(w.b)}, ${many(w.n, 'flight')}`)); } m.append(ul); }
  for (const p of R.ports) { const t = el('span', 'tag', p.code); t.setAttribute('aria-hidden', 'true'); tags.push(t); m.append(t); }
  if (!R.ways.length) e.classList.add('empty');
  let M = null; const small = () => W < 620;
  /* Airport codes go beside their marks, busiest first, off the routes if there's room, and one that would cover another is left off */
  e.set = () => {
    const b = boxOf(m); M = frame(R, { x: 0, y: b.y, w: W, h: b.h }, small() ? { l: 34, r: 34, t: 30, b: 34 } : { l: 90, r: 90, t: 40, b: 60 }, small());
    const ink = []; for (const w of R.ways) for (const turn of M.turns) M.path(w, turn).forEach((c, i, all) => { if (!i) return; const a = all[i - 1], n = Math.min(60, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 5)); for (let k = 0; k < n; k++) ink.push([a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n]); });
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
    x.lineCap = x.lineJoin = 'round'; for (const w of R.ways) { p.ink(INKS[route], 1); x.lineWidth = (small() ? 2.6 : 3.4) + Math.min(small() ? 5 : 8, Math.sqrt(w.n - 1) * (small() ? 1.5 : 2.4)); x.beginPath(); for (const turn of M.turns) M.path(w, turn).forEach((c, i) => x[i ? 'lineTo' : 'moveTo'](...c)); x.stroke(); }
    for (const q of [...R.ports].reverse()) { const s = mark(q), g = small() ? 1.5 : 2.5; p.bare(q.x - s / 2 - g, q.y - s / 2 - g, s + 2 * g, s + 2 * g, s * .4); p.box(INKS[port], q.x - s / 2, q.y - s / 2, s, s, s * .3); p.box(INKS[route], q.x - s / 2, q.y - s / 2, s, s, s * .3); }
    x.restore();
  });
  if (!land) json(HOME + 'assets/land.json').then(d => { if (Array.isArray(d)) { land = d; if (e.isConnected) again([e]); } }).catch(() => {});
  return e;
}
/* ---------- The foot of the page. It lies flat and unprinted under the sheet, and lifting the sheet uncovers it ---------- */
function foot(d) {
  const any = k => Object.values(years).some(y => y.totals[k]), used = { weather: !asked && weatherNow(d), steps: d.steps || any('steps'), flights: d.flights?.latest || flying() || $('.map'), map: $('.map'), climbed: d.climbed?.peak || any('climbed'), dictated: d.dictated || any('dictated'), claude: d.claude || any('claude'), music: d.music || any('music'), films: d.films || any('films'), meetings: d.meetings || any('meetings'), granola: shows('meetings') && list(d.meetings?.sources).includes('granola'), writing: d.writing?.words || any('writing'), code: d.code || any('code'), type: true };
  const web = u => { try { return new URL(u).protocol === 'https:' ? u : null; } catch { return null; } }, ul = el('dl', 'credits');
  for (const s of list(config.sources)) if (used[s.for] && (s.for === 'map' || s.for === 'type' || s.for === 'granola' || shows(s.for))) ul.append(el('div', '', el('dt', '', str(s.what, 40)), ...list(s.links).map(([t, u], i) => [t, (!i && config.profiles?.[s.for]) || u]).map(([t, u]) => el('dd', '', linked(str(t, 60), web(u))))));
  const t = dayOf(d.updatedAt), last = el('div', 'last'); if (d.sample) last.append(el('p', '', 'Sample data. None of this is real.')); if (t) last.append(el('p', '', old(t) ? `Last updated on ${niceDay(t)}` : `Updated on ${niceDay(t)}`));
  if (!asked) for (const y of pastYears()) { const a = el('a', '', y); a.href = addressOf(y); last.append(el('p', '', a)); }
  try { const u = new URL(config.homeUrl, location.href); if (/^https?:$/.test(u.protocol)) { const a = el('a', '', u.hostname); a.href = u.href; last.append(el('p', '', a)); } } catch {}
  end.textContent = ''; end.append(el('h2', '', 'Acknowledgements and sources'), ul, last);
}
/* Closed, the foot waits behind the end of the sheet and isn't part of the scroll at all, so the page ends where the sheet does. The html element has the class "closed" then.
   A flick that reaches the end lifts the sheet a little with the speed it had left, and it pings back down. Only pulling on, on purpose, opens it: then the foot joins the
   scroll, and any scroll up shuts it again. The Down, Page Down, Space and End keys mean it, so they open it too, and so does tabbing to a link in it.
   With less motion asked for, or a foot too tall or a sheet too short for this, the foot is simply the end of the page. */
let plainFoot = true, up = 0, mode = '', frame0 = 0, from = 0, began = 0, peak = 0, power = 2, aimed = 0, last = 0;
const shutAt = () => sheet.offsetHeight - innerHeight, isShut = () => root.classList.contains('closed'), atEnd = () => scrollY >= root.scrollHeight - innerHeight - 1.5;
const pin = () => { end.style.setProperty('--sink', Math.min(0, innerHeight - end.offsetHeight) + 'px'); const p = calm.matches || end.offsetHeight > innerHeight - 40 || sheet.offsetHeight < innerHeight + 40; if (p) { halt(); root.classList.remove('closed'); } else if (plainFoot || scrollY <= shutAt() + 1) close(); plainFoot = p; under(); };
/* less whatever the browser's own bounce has already lifted */
function lift(y) { up = y; const over = Math.max(0, scrollY - Math.max(0, root.scrollHeight - innerHeight)); sheet.style.transform = y - over > .1 ? `translateY(${over - y}px)` : ''; }
const close = () => { if (!isShut() && !end.contains(document.activeElement)) root.classList.add('closed'); };
const halt = () => { cancelAnimationFrame(frame0); frame0 = 0; mode = ''; lift(0); };
/* The sheet's own movements. up is how far it's lifted */
const small = () => innerWidth < 620, RISE = 170, FALL = 230, BOUNCE = .15, MOST = () => small() ? 66 : 118;
const begin = m => { mode = m; began = 0; from = up; if (!frame0) { last = 0; frame0 = requestAnimationFrame(move); } };
function move(t) {
  const dt = last ? Math.min(50, t - last) : 16; last = t; began ||= t - dt; const q = t - began; let on = true;
  if (mode === 'fling') { const k = Math.min(1, q / RISE); lift(from + (peak - from) * (1 - (1 - k) ** power)); if (k === 1) { mode = 'fall'; from = peak; began = t; } }
  else if (mode === 'fall') { // dropped, then one small bounce
    const long = FALL * Math.sqrt(Math.max(.35, Math.min(1.2, from / 90))), hop = long * Math.sqrt(BOUNCE); if (q < long) lift(from * (1 - (q / long) ** 2)); else if (q < long + 2 * hop) { const k = (q - long) / hop - 1; lift(from * BOUNCE * (1 - k * k)); } else { lift(0); mode = ''; on = false; } }
  else if (mode === 'pull') { lift(up + (aimed - up) * (1 - Math.exp(-dt / 45))); if (!held && t - turned > 130) { mode = 'fall'; from = up; began = t; } }
  else if (mode === 'open') { const tall = end.offsetHeight, k = Math.min(1, q / 420); lift(from + (tall - from) * (1 - (1 - k) ** 3)); if (k === 1) { on = false; mode = ''; showFoot(); } }
  else on = false;
  frame0 = on ? requestAnimationFrame(move) : 0;
}
const showFoot = () => { halt(); root.classList.remove('closed'); under(); root.classList.remove('snap'); scrollTo({ top: root.scrollHeight, behavior: 'instant' }); lastY = scrollY; way = 0; };
const open = () => { if (!isShut() || mode === 'open') return; pulled = 0; begin('open'); };
/* How far the sheet gives under so many pixels of pull: less and less */
const give = d => { const most = small() ? 190 : 230; return most * (1 - Math.exp(-d / (most * 1.7))); };

/* The end reached with speed left over. The lift starts out as fast as the page was going, so the two are one movement */
let speeds = [], landed = false;
function arrive() {
  const t = performance.now(), v = Math.max(0, ...speeds.filter(q => t - q.t < 90).map(q => q.v)); speeds = []; if (held || mode === 'open' || v < .15 || !(t - turned < 200 || t - touched < 3500)) return;
  const least = small() ? 28 : 58, most = MOST(); peak = Math.max(up, least * Math.min(1, v / .45) + (most - least) * (1 - Math.exp(-v / 3))); power = Math.max(1.6, Math.min(9, v * RISE / Math.max(1, peak - up))); spent = true; pulled = 0; begin('fling');
}

/* Wheels and trackpads. After the fingers lift, a trackpad goes on sending turns that die away, and none of those count: a pull is one that keeps up, or grows again.
   A wheel with notches sends them one by one, so there it's how many */
let turned = 0, touched = 0, spent = false, pulled = 0, pullAt = 0, turns = [], notches = 0;
addEventListener('wheel', e => {
  const t = performance.now(), gap = t - turned, d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1); if (e.ctrlKey) return; turned = t;
  if (gap > 160) { turns = []; spent = false; pulled = 0; pullAt = t; } if (gap > 1200) notches = 0;
  if (d < 0) { pulled = 0; notches = 0; spent = true; if (mode === 'pull') begin('fall'); return; } if (!d) return;
  turns.push({ t, d }); turns = turns.filter(q => t - q.t < 420); if (e.defaultPrevented) { spent = true; pullAt = t; return; } if (!isShut() || !atEnd() || mode === 'open') { pullAt = t; return; }
  const notched = e.deltaMode === 1 || (d >= 100 && Math.abs(e.wheelDeltaY || 0) % 120 === 0 && gap > 30);
  if (notched) { if (mode !== 'fling') { notches++; pulled += d * .6; aimed = Math.min(give(pulled), MOST()); if (notches >= 4) return open(); begin('pull'); } return; }
  const mean = (a, b) => { const q = turns.filter(q => t - q.t >= a && t - q.t < b); return q.length ? q.reduce((s, z) => s + z.d, 0) / q.length : 0; }, now = mean(0, 70), then = mean(170, 260), before = mean(70, 150);
  if (spent) { if (t - pullAt > 260 && now > 7 && then && now >= then * .86 && before >= then * .8) { spent = false; pulled = 0; pullAt = t; } else return; } // it's keeping up, so the fingers are still on it
  else if (then && now < then * .72) { spent = true; if (mode === 'pull') begin('fall'); return; }
  pulled += d; const kept = t - pullAt; aimed = Math.min(give(pulled), kept < 320 ? MOST() : 1e3); if (kept > 480 && pulled > Math.min(420, end.offsetHeight * .6)) return open(); if (mode !== 'pull') begin('pull');
}, { passive: true });
/* Touch. The sheet goes with the finger, and stays open if it's let go far enough up, unless that was only a flick */
let finger = null; const tip = e => e.touches[0]?.clientY;
addEventListener('touchstart', () => { held = true; finger = null; speeds = []; if (up && mode !== 'open') { aimed = up; begin('pull'); } }, { passive: true });
addEventListener('touchmove', e => { const y = tip(e), t = performance.now(); touched = t; if (e.touches.length !== 1 || !isShut() || !atEnd() || mode === 'open') { finger = null; return; } finger ||= { y, t, d: 0 }; finger.d = finger.y - y; if (finger.d < 0) { finger.y = y; finger.d = 0; } if (finger.d || up) { aimed = give(finger.d); if (mode !== 'pull') begin('pull'); } }, { passive: true });
for (const n of ['touchend', 'touchcancel']) addEventListener(n, e => { held = e.touches.length > 0; const t = performance.now(); touched = t; if (held) return; if (finger && n === 'touchend' && t - finger.t > 280 && finger.d > Math.min(230, end.offsetHeight * .42)) open(); else if (mode === 'pull') begin('fall'); finger = null; rest(); }, { passive: true });
/* Keys mean it */
addEventListener('keydown', e => { if (!isShut() || e.defaultPrevented || e.altKey || e.shiftKey || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName) || !(e.key === 'End' || (e.key === 'ArrowDown' && e.metaKey) || (atEnd() && /^(ArrowDown|PageDown| )$/.test(e.key)))) return; root.classList.remove('snap'); if (!atEnd()) scrollTo({ top: root.scrollHeight, behavior: 'instant' }); e.preventDefault(); open(); });
/* The browser thinks a link under the sheet is already in view, so when one gets the keyboard the sheet moves off it */
end.addEventListener('focusin', e => {
  if (isShut()) showFoot();
  const q = e.target.getBoundingClientRect(), f = end.getBoundingClientRect(), o = q.top - f.top, H = sheet.offsetHeight, room = innerHeight; if (q.top > sheet.getBoundingClientRect().bottom + 8 && q.bottom < room - 8) return;
  scrollTo({ top: Math.max(H - Math.max(0, room - f.height) - o + 24, H + o + q.height + 24 - room), behavior: 'instant' });
});
/* What shows past the end of the page, when the browser lets it bounce, is the colour of <html>: paper at the top and the foot's at the bottom */
const under = () => { root.classList.toggle('ended', scrollY > innerHeight * .5 && scrollY > shutAt() - 200); root.classList.toggle('snap', snaps() && !wheeling && !(heading >= 0 && scrollY > gridAt() - 2) && (isShut() || scrollY < shutAt() - 100)); };

/* ---------- The page rests on the opening or on the grid, never between them. From the grid down it's free, and on the way back up it stops at the grid first ----------
   For touch that's the browser's own scroll snap, in now.css, which goes on from the finger in one movement. It isn't for wheels and trackpads: it can go back the way
   you came, or fly past the grid. So there one push is one move, and what's left of the push after that is ignored until there's a new one. */
let wheeling = false, heading = 0, gliding = null, eaten = false, sum = 0, push = { t: 0, m: 0, top: 0, low: 0, way: 0, a: 0 };
const snaps = () => !asked && !solo && !calm.matches && !!$('.rest'), gridAt = () => { const g = $('.rest'); return g ? Math.round(g.getBoundingClientRect().top - sheet.getBoundingClientRect().top) : 0; };
function glide(to) {
  if (gliding?.to === to) return; cancelAnimationFrame(gliding?.id); wheeling = true; under(); const from = scrollY, long = 420 + 260 * Math.min(1, Math.abs(to - from) / innerHeight), g = gliding = { to, id: 0 }; let t0 = 0;
  const go = t => { t0 ||= t - 16; const k = Math.min(1, (t - t0) / long); scrollTo({ top: from + (to - from) * (1 - (1 - k) ** 3.4), behavior: 'instant' }); if (k < 1) g.id = requestAnimationFrame(go); else if (gliding === g) gliding = null; }; g.id = requestAnimationFrame(go);
}
const unglide = () => { if (gliding) cancelAnimationFrame(gliding.id); gliding = null; eaten = false; };
/* Is this turn of the wheel the start of a new push? Yes after a pause, the other way, or if they grow again once they've died down. A busy computer can leave pauses in the
   tail of one push, but there each turn is smaller than the last, so for a second after the last one that still counts as the same push */
function fresh(d, t) {
  const p = push, a = Math.abs(d), w = Math.sign(d); const gap = t - p.t, tail = gap < 1000 && (a < p.a * .97 || (a < 5 && a <= p.a)); if (w !== p.way || (gap > 140 && !tail)) { push = { t, m: a, top: a, low: 0, way: w, a }; return true; }
  p.t = t; p.a = a; p.m += (a - p.m) * .4; p.top = Math.max(p.top, p.m); if (p.low) p.low = Math.min(p.low, p.m); else if (p.m < p.top * .6) p.low = p.m; if (p.low && p.m > p.low * 1.9 + 5) { push = { t, m: a, top: a, low: 0, way: w, a }; return true; } return false;
}
if (!asked) page.addEventListener('wheel', e => {
  if (!snaps() || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY || (window.visualViewport?.scale || 1) > 1.01) return; if (!wheeling) { wheeling = true; under(); }
  const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1), first = fresh(d, e.timeStamp || performance.now()), y = scrollY, g = gridAt(); if (first) { eaten = false; sum = 0; }
  if (gliding) { e.preventDefault(); if (first && Math.sign(d) !== Math.sign(gliding.to - y) && Math.abs(gliding.to - y) > 1) { glide(d > 0 ? g : 0); } eaten = true; return; }
  if (eaten) return e.preventDefault();
  if (d > 0 ? y < g - 1 : y > 1 && y <= g + 1) { e.preventDefault(); sum += Math.abs(d); if (sum >= 5) { eaten = true; glide(d > 0 ? g : 0); } }
  else if (d < 0 && y > g && y + d <= g) { e.preventDefault(); eaten = true; scrollTo({ top: g, behavior: 'instant' }); }
}, { passive: false });
/* A wheel with notches scrolls smoothly by itself, so it can still be on its way up past the grid */
addEventListener('scroll', () => { if (wheeling && !gliding && !held && snaps() && push.way < 0 && lastY > gridAt() + 1 && scrollY < gridAt()) { eaten = true; scrollTo({ top: gridAt(), behavior: 'instant' }); } }, { passive: true });
let lastTip = 0; addEventListener('touchstart', e => { unglide(); wheeling = false; heading = 0; lastTip = tip(e); under(); }, { passive: true });
addEventListener('touchmove', e => { const y = tip(e), d = lastTip - y; if (Math.abs(d) < 2) return; lastTip = y; if (Math.sign(d) !== heading) { heading = Math.sign(d); under(); } }, { passive: true });
addEventListener('keydown', e => {
  const down = /^(ArrowDown|PageDown)$/.test(e.key) || (e.key === ' ' && !e.shiftKey), back = /^(ArrowUp|PageUp)$/.test(e.key) || (e.key === ' ' && e.shiftKey); if (!down && !back && !/^(Home|End|Tab)$/.test(e.key)) return;
  const y = scrollY, g = gridAt(); if ((down || back) && snaps() && !e.defaultPrevented && !e.metaKey && !e.altKey && !e.ctrlKey && !/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName) && (down ? y < g - 1 : y > 1 && y <= g + 1)) { e.preventDefault(); return glide(down ? g : 0); }
  unglide(); wheeling = false; heading = 0; under();
}); addEventListener('pointerdown', unglide, { passive: true });

/* Once the foot is open, letting go part of the way slides it shut, unless four fifths of it still shows and it was on its way down. Moves nobody made by hand are left alone */
const OPEN = .8; let settling = 0, waiting = 0, lastY = scrollY, way = 0, held = false, hand = '', lastT = 0;
const letGo = e => { clearTimeout(waiting); if (settling) { cancelAnimationFrame(settling); settling = 0; lastY = scrollY; } hand = e.type === 'keydown' ? 'key' : e.type; if (e.deltaY) way = Math.sign(e.deltaY); else if (hand === 'key') way = /^(ArrowDown|PageDown|End)$/.test(e.key) || (e.key === ' ' && !e.shiftKey) ? 1 : /^(ArrowUp|PageUp|Home| )$/.test(e.key) ? -1 : 0; };
function settle() {
  /* Let go between the opening and the grid some other way, by the scroll bar say. With less motion it's a jump */
  if (!asked && hand && way && !held && !gliding && !root.classList.contains('snap')) { const y = gridAt(), to = way > 0 ? y : 0; if (y && scrollY > 1 && scrollY < y - 1) return calm.matches ? scrollTo({ top: to, behavior: 'instant' }) : glide(to); }
  /* A few pixels past the grid is a near miss, so it settles back, if the grid is all on screen */
  if (snaps() && hand && !held && !gliding && $('#data')?.offsetHeight <= innerHeight + 2) { const y = gridAt(); if (scrollY > y + 1 && scrollY < y + 40 && !atEnd()) glide(y); }
  if (plainFoot || isShut()) return; const shut = shutAt(), open = root.scrollHeight - innerHeight, tall = open - shut, from = scrollY; if (from <= shut + 1) { close(); return under(); } if (held || settling || !hand || !way || from > open - 2 || end.contains(document.activeElement)) return;
  const to = way > 0 && (hand === 'key' || from - shut >= tall * OPEN) ? open : shut, long = 260 + Math.abs(to - from) * .5; let t0 = 0;
  const go = t => { t0 ||= t; const f = Math.min(1, (t - t0) / long); lastY = from + (to - from) * (1 - (1 - f) ** 3); scrollTo({ top: lastY, behavior: 'instant' }); settling = f < 1 ? requestAnimationFrame(go) : 0; if (f === 1 && to === shut) { close(); under(); } }; settling = requestAnimationFrame(go);
}
const rest = () => { clearTimeout(waiting); waiting = setTimeout(settle, 'onscrollend' in window ? 160 : 260); };
addEventListener('scroll', () => {
  under(); if (settling) return; const d = scrollY - lastY, t = performance.now(), dt = t - lastT; if (Math.abs(d) < 1) { if (up) lift(up); return; } lastY = scrollY; lastT = t; way = Math.sign(d); if (!('onscrollend' in window) || (wheeling && isShut())) rest(); else clearTimeout(waiting);
  const at = isShut() && atEnd(); if (d > 0) { if (!at || !speeds.length) speeds.push({ t, v: d / Math.max(8, Math.min(dt, 34)) }); speeds = speeds.slice(-4); if (at && !landed) { landed = true; arrive(); } } else speeds = []; if (!at) { landed = false; if (up && mode !== 'open' && d < 0) halt(); }
}, { passive: true });
addEventListener('scrollend', () => { if (!settling) rest(); });
for (const t of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(t, letGo, { passive: true });
addEventListener('wheel', () => { if (isShut()) rest(); }, { passive: true }); // the last turn can come after the scrolling has stopped
for (const t of ['pointerup', 'keyup']) addEventListener(t, () => { if (!settling) rest(); }, { passive: true });
/* ---------- Putting it together ---------- */
/* The place name is as big as it can be: on one line or two, with its feet under the glass */
function fitPlace() {
  if (!$('.first')) return;
  const f = $('.first'), n = $('.place'), c = f.querySelector('.cubes'), cs = getComputedStyle(f), wide = f.clientWidth - 2 * parseFloat(cs.paddingLeft), top = Math.max(...[...f.querySelectorAll('.say,.now')].filter(e => !c || boxOf(e).y < boxOf(c).y).map(e => boxOf(e).y + boxOf(e).h)) - boxOf(f).y;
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
function measure() {
  for (const g of page.querySelectorAll('.grid')) {
    const { cell, row, room, type } = cellsOf(parseFloat(g.style.getPropertyValue('--c')) || columnsNow()); g.style.setProperty('--cell', cell + 'px'); g.style.setProperty('--row', row + 'px'); root.style.setProperty('--room', room + 'px');
    for (const t of ['roomy', 'tight', 'tiny']) root.classList.toggle(t, t === type || (t === 'tight' && type === 'tiny'));
  }
}
/* Each piece of glass takes the colour used least so far, and never one that a neighbour has */
function dye(all) {
  const S = inkset.stains, used = S.map(() => 0); let k = 0; for (const g of all) if (g.el?.keep) g.tint = S[g.el.stain % S.length]; all.forEach(g => { if (g.el?.keep) return; const near = all.filter(o => o !== g && o.tint && o.x < g.x + g.w + 40 && o.x + o.w > g.x - 40 && o.y < g.y + g.h + 40 && o.y + o.h > g.y - 40).map(o => o.tint), free = S.map((c, i) => [near.includes(c) ? 1 : 0, S.indexOf(c) === i ? used[i] : 99, (i - k + S.length) % S.length, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]), want = g.el?.stain, i = Number.isInteger(want) && !near.includes(S[want % S.length]) ? want % S.length : free[0][3]; g.tint = S[i]; used[i]++; k = i + 1; });
}
const pane = (e, more = {}) => { const b = boxOf(e), m = Math.min(b.w, b.h); return { el: e, ...b, r: W < 620 ? Math.min(26, m / 2) : Math.min(44, m / 2), bevel: Math.min(W < 620 ? 24 : 40, m * .3), body: .5, zoom: .95, ...more }; };
function layout() {
  W = root.clientWidth; measure(); for (const e of page.querySelectorAll('.cube .big,.tile .value,.tile .label')) { e.style.fontSize = ''; const k = e.parentElement.clientWidth - 2 * parseFloat(getComputedStyle(e.parentElement).paddingLeft); if (e.scrollWidth > k + 1) e.style.fontSize = parseFloat(getComputedStyle(e).fontSize) * k / e.scrollWidth + 'px'; } fitPlace(); for (const e of live) e.set(); pin(); H = Math.ceil(page.offsetHeight); glass = [...page.querySelectorAll('.glass')].map(e => pane(e, e.matches('.tile') ? { body: .34, zoom: 1, r: tileR(), bevel: root.classList.contains('tight') ? 11 : W < 620 ? 14 : 18 } : {})).map(g => g.el.shape ? joined(g.el, g) : g); for (const e of live) glass.push(...e.glass()); if (inkset.stains) dye(glass.filter(g => !g.lens && !g.draw)); if (inkset.body != null) for (const g of glass) if (!g.lens) g.body = inkset.body;
}
const ALL = () => ({ x: 0, y: 0, w: W, h: H });
function ink() {
  if (!press.start()) return flat(); press.size(W, H); press.plates = null; const [a, b] = draw(ALL()); press.plate(0, a); press.plate(1, b); a.width = b.width = 0;
  Object.assign(lit, { x: aim.x, y: aim.y }); press.light = [lit.x, lit.y]; press.print(ALL()); press.show(ALL(), glass); root.classList.add('inked');
}
/* Print some of the page again, straight away or as it dries */
let drying = 0;
function again(els, slow) {
  if (!press.gl) return ink(); const q = els.filter(Boolean).map(e => e.nodeType ? boxOf(e) : e), pad = 14, x = Math.max(0, Math.min(...q.map(b => b.x)) - pad), y = Math.max(0, Math.min(...q.map(b => b.y)) - pad), r = { x, y, w: Math.min(W, Math.max(...q.map(b => b.x + b.w)) + pad) - x, h: Math.min(H, Math.max(...q.map(b => b.y + b.h)) + pad) - y };
  const k = press.k, x2 = Math.min(press.w, Math.ceil((r.x + r.w) * k)), y2 = Math.min(press.h, Math.ceil((r.y + r.h) * k)); r.x = Math.floor(r.x * k) / k; r.y = Math.floor(r.y * k) / k; r.w = x2 / k - r.x; r.h = y2 / k - r.y;
  const [a, b] = draw(r); press.patch(0, a, r); press.patch(1, b, r); cancelAnimationFrame(drying); const step = f => { press.print(r, f); press.show(r, glass); }; if (!slow || calm.matches) return step(1);
  let t0 = 0; const go = t => { t0 ||= t; const f = Math.min(1, (t - t0) / 500); step(f); if (f < 1) drying = requestAnimationFrame(go); }; drying = requestAnimationFrame(go);
}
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
  for (const g of glass) { if (g.tint && !g.draw) { x.fillStyle = g.tint; x.beginPath(); x.roundRect(g.x * k, g.y * k, g.w * k, g.h * k, g.r * k); x.fill(); } g.flat?.(x, k); } x.globalCompositeOperation = 'source-over'; x.fillStyle = c.ink; for (const f of tops) f((a, b, w, h, r, t) => { x.globalAlpha = t; x.beginPath(); x.roundRect(a * k, b * k, w * k, h * k, r * k); x.fill(); }); x.globalAlpha = 1; x.strokeStyle = c.ink; x.lineWidth = 3 * k; for (const g of glass) if (g.lens) { x.beginPath(); x.roundRect(g.x * k, g.y * k, g.w * k, g.h * k, g.r * k); x.stroke(); }
}
/* A sheet of grain for words when there's no shader to wear them */
function grain() { const c = document.createElement('canvas'); c.width = c.height = 180; const x = c.getContext('2d'), g = x.createImageData(180, 180); for (let i = 3; i < g.data.length; i += 4) g.data[i] = Math.random() < .13 ? 90 : 255; x.putImageData(g, 0, 0); root.style.setProperty('--grain', `url(${c.toDataURL()})`); }

function remake() {
  paints = []; tops = []; live = []; page.textContent = ''; W = root.clientWidth; shape = columnsNow(); $('#widget-css')?.remove();
  const css = [...new Set(everyWidget(context()).map(s => s.css).filter(Boolean))].join('\n'); if (css) { const s = el('style', '', css); s.id = 'widget-css'; document.head.append(s); }
  if (solo) { alone(); foot(data); layout(); ink(); clipped(); return; }
  root.classList.toggle('one', !!asked); if (!asked) page.append(first(data)); else if (data.failed) page.append(el('p', 'plain', "The latest isn't loading. Try again in a bit."));
  if (year) { const all = theGrid(), flown = num(years[year].flights?.count) ? theMap() : null; if (asked) page.append(...[all, flown].filter(Boolean)); else if (all || flown) page.append(el('div', 'rest', all, flown)); if (!all) $('.now a')?.parentElement.remove();
    if (all && inkset.low?.[2]) paints.unshift(p => { const b = boxOf(all), [k, , t] = inkset.low; p.disc(INKS[k], W < 620 ? W * .9 : W * .5, b.y + b.h * .5, W < 620 ? W * .5 : W * .27, t); }); }
  foot(data); layout(); ink();
}
let shape = 0; // how many columns the page was last made for

const json = u => fetch(u, { cache: 'no-cache' }).then(r => { if (!r.ok) throw Error(r.status); return r.json(); });
async function read() {
  try { const d = await json(SOURCE); if (!d || typeof d !== 'object') throw 0; data = d; } catch { if (!data.updatedAt) data = { failed: true }; }
  if (zoneOK(data.location?.timezone)) zone = data.location.timezone;
  years = readYears(data.years); for (const y of Object.keys(years)) if (+y < config.firstYear) delete years[y];
  year = asked && years[asked]?.elapsed ? asked : asked && !data.failed && !solo ? null : thisYear();
}
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); press.gl = null; cancelAnimationFrame(shining); shining = 0; }); canvas.addEventListener('webglcontextrestored', () => ink());
async function start() {
  try { const c = await json(HOME + 'config.json'), hex = o => o && ['ink', 'sky', 'sun', 'land', 'glass', 'paper'].every(k => /^#[0-9a-f]{6}$/i.test(o[k])); if (!list(c.palettes).every(hex) || !list(c.palettes).length) delete c.palettes; Object.assign(config, c); } catch {}
  inkset = config.palettes[(+ask.get('palette') || +config.palette || 1) - 1] || config.palettes[0]; for (const k of ['ink', 'sky', 'sun', 'land', 'glass', 'paper']) root.style.setProperty('--' + k, inkset[k]); root.style.setProperty('--foot', `var(--${inkset.foot?.[0] || 'land'})`); $('meta[name=theme-color]').content = inkset.paper;
  if (config.title) document.title = config.title; if (config.description) $('meta[name=description]').content = config.description;
  root.classList.toggle('cleanwords', wordsClean()); grain(); await Promise.all([read(), ...['500 40px Sentient', '600 16px "Familjen Grotesk"'].map(f => document.fonts.load(f).catch(() => {}))]); W = root.clientWidth; if (asked && !year && !data.failed) return location.replace(addressOf()); if (asked && year) document.title = `Here's my ${year} in data`; [aim.x, aim.y] = resting(); remake(); await document.fonts.ready; document.fonts.addEventListener('loadingdone', () => { layout(); ink(); });
  let w = root.clientWidth, h = innerHeight, wait = 0; addEventListener('resize', () => { pin(); clearTimeout(wait); wait = setTimeout(() => { if (root.clientWidth === w && Math.abs(innerHeight - h) < (W < 1240 ? 140 : 8)) return; w = root.clientWidth; h = innerHeight; if (columnsNow() !== shape) return remake(); layout(); ink(); }, 120); });
  setInterval(() => { if (document.hidden || data.sample) return; const s = $('.say'); if (!s) return; const f = flying(), set = (e, t) => { if (e && e.textContent !== t) { e.textContent = t; return true; } };
    if (started !== !!f) { started = !!f; return remake(); }
    if (!f) { if (set(s, s.textContent.replace(/\d\d:\d\d/, clock()))) again([s]); return; }
    const c = $('.left'), [, a, b] = c.children; if (set(a, span(f.left)) | set(b, `${span(f.gone)} flown`)) again([c]); }, 3e4); let started = !!flying();
  setInterval(async () => { if (document.hidden || data.sample) return; const was = JSON.stringify(data); await read(); if (asked && !year) return; if (JSON.stringify(data) !== was) remake(); }, 6e5);
}
/* Each widget file adds itself to a list, so one that fails to load or run never takes the page with it */
const join = f => { try { f(now); } catch (e) { console.error('A widget file stopped:', e); } };
list(window.NOW).forEach(join); window.NOW = { push: join };
start();
})();
