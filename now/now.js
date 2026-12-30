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
  name: '', title: '', description: '', homeUrl: '/', palette: 1,
  palettes: [{"ink": "#1b1533", "paper": "#f7f5f1", "sky": "#ff8fb0", "sun": "#ffd23d", "land": "#6353dc", "glass": "#ffffff", "wash": [], "cloud": 0, "mark": "land", "stain": 0.95, "body": 0.15, "stains": ["#ff93b4", "#c9dc4f", "#8fd0ee", "#ffa95a", "#bba2f7", "#ffd84a"], "home": 0.4, "map": {"land": ["sun", 1], "route": "land", "port": "sky"}, "peak": {"far": ["sky", 0.35], "face": ["land", 0.45], "shade": ["land", 1]}, "foot": ["sky", "sun"], "tabs": ["sky", "land"]}],
  units: { distance: 'km', temperature: 'C' },
  cubes: ['flight', 'location', 'weather', 'steps', 'countries', 'days', 'flights', 'music', 'films', 'meetings', 'writing', 'code', 'tabs', 'centre', 'climbed', 'dictated', 'claude'],
  blogHosts: [], // where links to blog posts may go, such as "blog.example.com"
  /* The credits at the foot of the page. Each is shown only while its data is. Open-Meteo's and GeoNames's licences need their links kept. */
  sources: [
    { for: 'weather', what: 'Weather', links: [['Open-Meteo', 'https://open-meteo.com/'], ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/']] },
    { for: 'flights', what: 'Flights', links: [['Flighty', 'https://flighty.com/']] },
    { for: 'map', what: 'Map', links: [['Natural Earth', 'https://www.naturalearthdata.com/'], ['OurAirports', 'https://ourairports.com/data/']] },
    { for: 'centre', what: 'Middle of the year', links: [['GeoNames', 'https://www.geonames.org/'], ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/']] },
    { for: 'climbed', what: 'Mountains', links: [['Wikidata', 'https://www.wikidata.org/']] },
    { for: 'steps', what: 'Steps', links: [['Apple Health', 'https://www.apple.com/health/']] },
    { for: 'music', what: 'Music', links: [['Apple Music', 'https://music.apple.com/']] },
    { for: 'films', what: 'Films', links: [['Letterboxd', 'https://letterboxd.com/']] },
    { for: 'meetings', what: 'Meetings', links: [['Apple Calendar', 'https://support.apple.com/guide/calendar/welcome/mac']] },
    { for: 'granola', what: 'Meeting notes', links: [['Granola', 'https://www.granola.ai/']] }, // only if the data's meetings.sources says so
    { for: 'writing', what: 'Writing', links: [['Substack', 'https://substack.com/']] },
    { for: 'code', what: 'Code', links: [['GitHub', 'https://github.com/']] },
    { for: 'dictated', what: 'Dictation', links: [['Wispr Flow', 'https://wisprflow.ai/']] },
    { for: 'claude', what: 'Claude', links: [['Claude Code', 'https://claude.com/claude-code']] },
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
      for (const g of glass) if (!!g.lens === top && g.w && g.x < r.x + r.w && g.x + g.w > r.x && g.y < r.y + r.h && g.y + g.h > r.y) { gl.uniform4f(u.box, g.x + g.w / 2, g.y + g.h / 2, g.w / 2, g.h / 2); gl.uniform1f(u.radius, g.r); gl.uniform1f(u.bevel, g.bevel); gl.uniform1f(u.body, g.body); gl.uniform1f(u.zoom, g.zoom); gl.uniform1f(u.stain, g.lens ? .16 : inkset.stain ?? .16); gl.uniform3fv(u.tint, rgb(g.tint || inkset.glass)); this.quad(u, g.x - 2, g.y - 2, g.w + 4, g.h + 4); } }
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
const track = d => { const M = d.music; return shows('music') && str(M?.track, 120) ? { ...M, title: str(M.track, 120), by: str(M.artist, 100), live: M.nowPlaying === true && !old(dayOf(d.updatedAt)), when: dayOf(M.playedAt) } : null; };
const stepsNow = d => { const S = d.steps, n = num(S?.today); return shows('steps') && n !== null ? { n, ref: dayOf(S.asOf) || today() } : null; };
function first(d) {
  const up = flying(), L = shows('location') ? d.location : null, city = str(L?.city, 60), country = str(L?.country, 60), T = weatherNow(d), S = stepsNow(d), M = track(d);
  const hi = config.name ? `Hiya, I'm ${config.name}` : 'Hiya', late = L && isDay(L.updatedAt) && old(L.updatedAt), time = zoneOK(L?.timezone) && !late;
  let say = hi + '.', place = 'Now', cubes = [];
  if (up) { const F = up.F, a = str(F.fromCity, 50) || str(F.from, 4), b = str(F.toCity, 50) || str(F.to, 4); say = `${hi}, and I'm in the air${a && b ? ', going from' : '.'}`; place = a && b ? `${a} to\u00a0${b}` : 'Flying'; }
  else if (city || country) { place = city || country; const where = city && country && country !== city ? the(country) : ''; say = late ? `${hi}. On ${niceDay(L.updatedAt)} I was in` : time ? `${hi}. It's ${clock()}${where ? ` in ${where}` : ''} and I'm in` : `${hi}, and I'm in`; }
  if (up) {
    const F = up.F, who = [str(F.airline, 60), str(F.number, 12)].filter(Boolean).join(' '), what = str(F.aircraft, 60);
    cubes.push(cube('left', span(up.left), 'to go', `${span(up.gone)} in so far`)); if (who || num(F.distanceKm)) cubes.push(cube('plane', num(F.distanceKm) ? dist(F.distanceKm) : str(F.number, 12), who, what));
  }
  if (T) cubes.push(cube('sky', `${deg(T.tempC)}°`, str(T.summary, 60), num(T.highC) !== null && num(T.lowC) !== null ? `${deg(T.highC)}° high, ${deg(T.lowC)}° low` : ''));
  const y = today().slice(0, 4), Y = years[y], C = Y?.countries.find(c => c.code === L?.countryCode);
  if (shows('days') && C && !late) cubes.push(cube('here', String(C.days), el('span', '', `${C.days === 1 ? 'day' : 'days'} in ${the(C.name)}`, el('span', 'yr', ` in ${y}`)), !up && isDay(L.since) && L.since.slice(0, 10) <= today() && city ? `In ${city} since ${niceDay(L.since)}` : ''));
  if (S) cubes.push(cube('walked', n0(S.n), S.ref === today() ? (S.n === 1 ? 'step today' : 'steps today') : `steps on ${niceDay(S.ref)}`));
  if (M) cubes.push(cube(M.title.length > 24 ? 'song long' : 'song', M.title.length > 64 ? M.title.slice(0, 62).replace(/\s+\S*$/, '') + '…' : M.title, M.by ? `by ${M.by}` : '', M.live ? "I'm playing this now" : `I last played this${old(M.when) ? ` on ${niceDay(M.when)}` : ''}`));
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

/* ---------- THE YEAR: a row for each month and a cube for each day. ----------
   All of it is in here. To swap it, replace this with anything that has the same five parts:
   make() returns the section, or null; set() runs before the page is measured; glass() returns any glass of its own;
   forget() drops a chosen country; and each paint it pushes onto `paints` draws its ink. */
const YEAR = (() => {
  const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  let cal = null, lands = null, which = null, G = null, only = null, day = 0, lens = null, slide = 0;
  const cells = () => { const b = boxOf(cal), n = Math.min(44, W * .09), s = (b.w - n) / 31, row = b.h / 12; return { b, n, s, row, at: i => { const d = years[year].days[i].date; const m = +d.slice(5, 7) - 1, k = +d.slice(8, 10) - 1; return [b.x + n + k * s, b.y + m * row + (row - s) / 2, m, k]; } }; };
  const lastDay = () => Math.max(0, years[year].elapsed - 1);
  const dayText = i => { const Y = years[year], d = Y.days[i], when = inUTC(d.date, { day: 'numeric', month: 'long' }), n = Y.names.get(d.code) || d.code; return d.ahead ? `${when}, still to come` : !d.code ? `${when}, not sure where` : [when, d.city, d.city === n ? '' : n].filter(Boolean).join(', '); };
  const unsure = (p, x, y, c) => { p.box(SKY, x, y, c, c, c * .27); const w = Math.max(1, c * .07); p.bare(x + w, y + w, c - 2 * w, c - 2 * w, c * .22); };
  const pressed = () => lands.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', only === b.code));
  function make() {
    cal = lens = null; if (!year || !shows('countries')) return null;
    const Y = years[year], C = Y.countries, done = Y.elapsed >= Y.total, all = C.length === 1 && Y.known === Y.elapsed, e = el('section', 'year');
    const head = !C.length ? `${year}, with no days filled in yet` : all ? (done ? `All of ${year} in ${the(C[0].name)}` : Y.elapsed === 1 ? `One day into ${year}, spent in ${the(C[0].name)}` : `${Y.elapsed} days into ${year}, all in ${the(C[0].name)}`) : done ? `${many(C.length, 'country', 'countries')} in ${year}` : `${many(Y.elapsed, 'day')} into ${year}, ${many(C.length, 'country', 'countries')} so far`;
    e.append(el('div', 'top', el('h2', '', head), switcher()));
    if (shows('days')) {
      cal = el('div', 'cal'); for (const [k, v] of Object.entries({ role: 'slider', tabindex: '0', 'aria-label': `Days of ${year}`, 'aria-valuemin': 1, 'aria-valuemax': Y.total })) cal.setAttribute(k, v);
      MONTHS.forEach(m => cal.append(el('span', '', m))); which = el('p', 'which', ' '); e.append(cal, which); wire(cal); day = lastDay(); paints.push(days);
    }
    lands = el('ul', 'lands'); C.forEach(c => { const i = el('i'), b = el('button', '', i, el('span', '', c.name), el('span', 'n', many(c.days, 'day'))); b.type = 'button'; b.code = c.code; b.setAttribute('aria-pressed', only === c.code); if (!cal) b.disabled = true; b.onclick = () => { only = only === c.code ? null : c.code; pressed(); again([cal, lands], true); }; lands.append(el('li', '', b)); paints.push(p => { const q = boxOf(i); face(p, c.code, q.x, q.y, q.w); }); });
    const gaps = Y.elapsed - Y.known; if (gaps > 0) { const i = el('i'); lands.append(el('li', '', el('div', 'row', i, el('span', '', 'Not sure'), el('span', 'n', many(gaps, 'day'))))); paints.push(p => { const q = boxOf(i); unsure(p, q.x, q.y, q.w); }); }
    if (lands.children.length) e.append(lands);
    return e;
  }
  function days(p) {
    G = cells(); const { s } = G, g = Math.max(.7, s * .055), c = s - 2 * g;
    years[year].days.forEach((d, i) => { const [x, y] = G.at(i); if (d.ahead || (only && d.code !== only)) { const z = Math.max(2, s * .14); p.box(SKY, x + (s - z) / 2, y + (s - z) / 2, z, z, z * .3); } else if (d.code) face(p, d.code, x + g, y + g, c); else unsure(p, x + g, y + g, c); });
  }
  /* A glass cube lies on whichever day you pick, and slides to the next */
  const lensAt = i => { const [x, y] = G.at(i), z = Math.max(W < 620 ? 40 : 0, G.s * 1.9); return { x: x + G.s / 2 - z / 2, y: y + G.s / 2 - z / 2, w: z, h: z, r: z * .3, bevel: z * .3, body: 0, zoom: .8, lens: true }; };
  const tell = () => { which.textContent = dayText(day); cal.setAttribute('aria-valuenow', day + 1); cal.setAttribute('aria-valuetext', dayText(day)); };
  function goTo(i) {
    i = Math.max(0, Math.min(years[year].total - 1, i)); if (i === day) return; day = i; tell(); if (!press.gl) return flat();
    again([which]); const from = { x: lens.x, y: lens.y }, to = lensAt(i); let t0 = 0; cancelAnimationFrame(slide);
    const step = t => { t0 ||= t; const f = calm.matches ? 1 : Math.min(1, (t - t0) / 160), e = 1 - (1 - f) ** 3, was = { ...lens }; lens.x = from.x + (to.x - from.x) * e; lens.y = from.y + (to.y - from.y) * e; const x = Math.min(was.x, lens.x) - 3, y = Math.min(was.y, lens.y) - 3; press.show({ x, y, w: Math.abs(was.x - lens.x) + lens.w + 6, h: Math.abs(was.y - lens.y) + lens.h + 6 }, glass); if (f < 1) slide = requestAnimationFrame(step); }; slide = requestAnimationFrame(step);
  }
  function wire(c) {
    const at = e => { const o = sheet.getBoundingClientRect(), k = Math.floor((e.clientX - o.left - G.b.x - G.n) / G.s), m = Math.max(0, Math.min(11, Math.floor((e.clientY - o.top - G.b.y) / G.row))), n = new Date(Date.UTC(+year, m + 1, 0)).getUTCDate(); return (Date.UTC(+year, m, Math.max(0, Math.min(n - 1, k)) + 1) - Date.UTC(+year, 0, 1)) / DAY; };
    let held = false; c.addEventListener('pointerdown', e => { held = true; goTo(at(e)); }); c.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || held) goTo(at(e)); }); for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => { held = false; }); c.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') goTo(lastDay()); });
    c.addEventListener('mousedown', e => e.preventDefault());
    c.addEventListener('keydown', e => { const d = years[year].days[day].date, by = k => { const x = new Date(Date.UTC(+year, +d.slice(5, 7) - 1 + k + 1, 0)), n = Math.min(x.getUTCDate(), +d.slice(8, 10)); return x.getUTCFullYear() !== +year ? day : (Date.UTC(+year, x.getUTCMonth(), n) - Date.UTC(+year, 0, 1)) / DAY; };
      const to = { ArrowRight: day + 1, ArrowLeft: day - 1, ArrowDown: by(1), ArrowUp: by(-1), PageDown: by(1), PageUp: by(-1), Home: 0, End: years[year].total - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); goTo(to); });
  }
  addEventListener('keydown', e => { if (e.key === 'Escape' && only && cal) { only = null; pressed(); again([cal, lands], true); } });
  return { make, set() { if (cal) tell(); }, glass() { if (!cal) return []; G = cells(); lens = lensAt(day); return [lens]; }, forget() { only = null; } };
})();
/* The switch between years. The flight map has one too, and they move together */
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
function frame({ ways }, b, pad, narrow, heart) {
  const pts = ways.flatMap(w => w.line).concat(ways.length && heart ? [[heart.lat, heart.lon]] : []), w = b.w - pad.l - pad.r, h = b.h - pad.t - pad.b, X0 = b.x + pad.l + w / 2, Y0 = b.y + pad.t + h / 2; let west = -170, east = 190, south = -50, north = 72, whole = !pts.length;
  if (pts.length) {
    const cross = new Float64Array(360); for (const r of ways) { const seen = new Set(); for (let i = 1; i < r.line.length; i++) { const p = r.line[i - 1][1], q = r.line[i][1]; for (let x = Math.floor(Math.min(p, q)); x <= Math.max(p, q); x++) seen.add(((x % 360) + 360) % 360); } for (const x of seen) cross[x] += r.n; }
    if (heart) cross[Math.floor(((heart.lon % 360) + 360) % 360)] += .001; const least = Math.min(...cross); let gap = 0, from = 0; for (let i = 0, run = 0; i < 720; i++) { run = cross[i % 360] === least ? run + 1 : 0; if (run > gap && run <= 360) { gap = run; from = i - run + 1; } }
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
  const F = Y.flights, R = readRoutes(F), C = shows('centre') ? Y.centre : null, mid = num(C?.lat) !== null && num(C?.lon) !== null && Math.abs(C.lat) <= 85 && Math.abs(C.lon) <= 180 ? C : null, done = Y.elapsed >= Y.total, n = num(F.count) ?? R.ways.reduce((s, w) => s + w.n, 0), e = el('section', 'map'), m = el('div', 'chartmap'), tags = [];
  e.append(el('div', 'top', el('h3', '', n ? `Where I flew in ${year}` : `No flights in ${year}${done ? '' : ' yet'}`), switcher(year)), m);
  if (R.ways.length) { const ul = el('ul', 'sr'); for (const w of [...R.ways].reverse()) { const c = q => R.ports.find(p => p.code === q).city; ul.append(el('li', '', `${c(w.a)} and ${c(w.b)}, ${many(w.n, 'flight')}`)); } m.append(ul); }
  for (const p of R.ports) { const t = el('span', 'tag', p.code); t.setAttribute('aria-hidden', 'true'); tags.push(t); m.append(t); }
  const facts = n ? [[n0(n), n === 1 ? 'flight' : 'flights'], num(F.distanceKm) ? split(dist(F.distanceKm)) : null, num(F.hoursInAir) ? [n0(F.hoursInAir), 'hours in the air'] : null, !mid && num(F.airports) ? [n0(F.airports), F.airports === 1 ? 'airport' : 'airports'] : null].filter(Boolean) : [];
  const where = mid && (str(mid.place, 60) || `${Math.abs(mid.lat)}° ${mid.lat < 0 ? 'S' : 'N'}, ${Math.abs(mid.lon)}° ${mid.lon < 0 ? 'W' : 'E'}`); if (where) facts.push([where[0].toUpperCase() + where.slice(1), `the middle of my ${year}`, 'song']);
  if (facts.length) { const c = el('div', 'cubes', ...facts.map(([a, l, k]) => cube(k || 'fact', a, l))); c.style.setProperty('--n', facts.length); c.dataset.n = facts.length; e.append(c); } if (!R.ways.length) e.classList.add('empty');
  let M = null, bead = null; const small = () => W < 620;
  /* Airport codes go beside their marks, busiest first, off the routes if there's room, and one that would cover another is left off */
  e.set = () => {
    const b = boxOf(m); M = frame(R, { x: 0, y: b.y, w: W, h: b.h }, small() ? { l: 34, r: 34, t: 30, b: 34 } : { l: 90, r: 90, t: 40, b: 60 }, small(), mid); if (mid) { const [x, y] = M.at(mid.lat, M.near(mid.lon)), z = small() ? 20 : 30; bead = { x: x - z / 2, y: y - z / 2, w: z, h: z, r: z * .32, bevel: z * .3, body: .1, zoom: 1, like: e.querySelector('.cube:last-child') }; } // the same glass as the cube that names it
    const ink = []; for (const w of R.ways) for (const turn of M.turns) w.line.forEach(([lat, lon], i) => { if (!i) return; const c = M.at(lat, lon + turn), a = M.at(w.line[i - 1][0], w.line[i - 1][1] + turn), n = Math.min(60, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 5)); for (let k = 0; k < n; k++) ink.push([a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n]); });
    const under = q => ink.filter(([x, y]) => x > q[0] && x < q[0] + q[2] && y > q[1] && y < q[1] + q[3]).length, taken = R.ports.map(p => { const s = mark(p); [p.x, p.y] = M.at(p.lat, M.near(p.lon)); return [p.x - s / 2, p.y - s / 2, s, s]; }).concat(bead ? [[bead.x, bead.y, bead.w, bead.h]] : []), hits = (a, c) => a[0] < c[0] + c[2] && a[0] + a[2] > c[0] && a[1] < c[1] + c[3] && a[1] + a[3] > c[1];
    R.ports.forEach((p, i) => { const t = tags[i]; t.hidden = false; const w = t.offsetWidth, h = t.offsetHeight, s = mark(p) / 2 + 5, spot = [[p.x + s, p.y - h / 2], [p.x - s - w, p.y - h / 2], [p.x - w / 2, p.y - s - h], [p.x - w / 2, p.y + s], [p.x + s * .4, p.y - s - h * .7], [p.x - s * .4 - w, p.y - s - h * .7], [p.x + s * .4, p.y + s - h * .3], [p.x - s * .4 - w, p.y + s - h * .3]].map(([x, y]) => [x, y, w, h]).filter(q => q[0] > 6 && q[0] + w < W - 6 && q[1] > b.y && !taken.some((c, j) => j !== i && hits(q, c))).map(q => [under(q), q]).sort((a, c) => a[0] - c[0])[0]?.[1];
      if (!spot) { t.hidden = true; return; } taken.push(spot); t.style.left = spot[0] - b.x + 'px'; t.style.top = spot[1] - b.y + 'px'; });
  };
  e.glass = () => bead ? [bead] : []; live.push(e);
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
/* ---------- Moving, making and taking in. A few of these are given room; the rest are a number and a few words ---------- */
/* Pictures in the glass are cut out of whatever's under them, so their ink stays clean */
const chip = (p, x, y, w, h, t = 1, i = markInk()) => { const r = Math.min(w, h) * .27; p.bare(x, y, w, h, r); p.box(i, x, y, w, h, r, t); };
const slab = (id, title, ...kids) => el('section', 'slab glass ' + id, el('h3', '', title), ...kids);
/* Numbers first, each with a word or two. The first row is the largest, the next is a step down. */
const stats = (...rows) => rows.map(r => r.filter(s => s && s[0] !== null)).filter(r => r.length).map((r, i) => el('div', i ? 'stats next' : 'stats', ...r.map(([n, l]) => el('p', '', el('span', 'big', String(n)), ' ', el('span', '', l)))));
const month = ref => `in ${inUTC(ref, { month: 'long' })}`;
/* A column for each day, with its number under it */
function columns(rows, unit, label, tell) {
  const pic = el('div', 'pic chart', ...rows.map(([d, v]) => el('span', '', el('b', '', label(v)), el('br'), inUTC(d, { weekday: 'short' })))), top = Math.max(1, ...rows.map(r => r[1])); pic.setAttribute('role', 'img'); pic.setAttribute('aria-label', rows.map(([d, v]) => `${niceDay(d)}, ${tell(v)}`).join('. '));
  paints.push(p => { const b = boxOf(pic); [...pic.children].forEach((c, i) => { const q = boxOf(c), high = b.h - q.h - 6, s = Math.min(q.w * .92, high / Math.max(3, top / unit)), g = s * .05, x = q.x + (q.w - s) / 2; if (!rows[i][1]) return p.box(markInk(), q.x + q.w / 2 - 3, b.y + high - 6, 6, 6, 2); for (let k = 0, left = rows[i][1] / unit; left > .1 || (!k && left > 0); k++, left--) { const h = Math.max(3, (s - 2 * g) * Math.min(1, left)); chip(p, x + g, b.y + high - k * s - g - h, s - 2 * g, h); } }); });
  return pic;
}
/* Totals for the week, month and year, with what to call each. If counting began partway through one, it says since when. */
function periods(T, since) {
  const ref = today(), from = isDay(since) ? since.slice(0, 10) : '', wk = iso(at(ref) - ((new Date(at(ref)).getUTCDay() + 6) % 7) * DAY);
  return [[num(T?.week), 'this week', wk], [num(T?.month), month(ref), ref.slice(0, 7) + '-01'], [num(T?.year), `in ${ref.slice(0, 4)}`, ref.slice(0, 4) + '-01-01']].filter(v => v[0] !== null).map(([v, l, start]) => [v, from > start ? `since ${niceDay(from)}` : l]).filter((v, i, a) => a.findIndex(q => q[0] === v[0]) === i);
}
/* One number to show. A count that began partway through is given whole, with the day it began; otherwise the shortest time with anything in it. */
function tally(T, since) {
  const all = periods(T, since).filter(v => v[0] > 0), part = all.filter(v => v[1].startsWith('since ')); return part.at(-1) || all[0];
}
const PART = {
  steps(d) {
    const S = d.steps; if (!S) return null; const ref = dayOf(S.asOf) || today(), wk = list(S.week?.days).filter(x => isDay(x.date) && num(x.steps) !== null).slice(-7), mean = v => num(v?.dailyAverage) || null, w = mean(S.week), rest = toDate(ref, S.month, S.year, mean); if (wk.length < 2 && !w && !rest.length) return null;
    const top = Math.max(1, ...wk.map(w => w.steps)), unit = [500, 1000, 2000, 2500, 5000, 10000, 20000].find(v => top / v <= 5) || 50000;
    return slab('steps', 'Steps', wk.length > 1 ? columns(wk.map(w => [w.date, w.steps]), unit, v => v < 1000 ? n0(v) : n1(v / 1000) + 'k', v => `${n0(v)} steps`) : null, ...stats([w && [n0(w), old(ref) ? 'a day that week' : 'a day this week']], rest.map(([l, v]) => [n0(mean(v)), `a day ${l}`])));
  },
  flights(d) {
    const F = d.flights?.latest; if (!F) return null; const a = str(F.fromCity, 50) || str(F.from, 4), z = str(F.toCity, 50) || str(F.to, 4), A = code(F.from), B = code(F.to); if (!a || !z) return null;
    const km = num(F.distanceKm), min = num(F.durationMin), late = num(F.delayMin); let pic = null;
    if (A && B) { const way = el('i'); pic = el('div', 'pic way', el('span', 'big', A), way, el('span', 'big', B)); pic.setAttribute('aria-hidden', 'true'); paints.push(p => { const q = boxOf(way), n = Math.max(4, Math.round(q.w / 18)), z = Math.min(q.w / n * .78, 16); for (let i = 0; i < n; i++) chip(p, q.x + i / (n - 1) * (q.w - z), q.y + (q.h - z) * (1 - Math.sin(i / (n - 1) * Math.PI)), z, z); }); }
    return slab('flights', `I last flew from ${a} to ${z}`, pic, el('p', 'by', [isDay(F.date) ? niceDay(F.date) : '', [str(F.airline, 60), str(F.number, 12)].filter(Boolean).join(' '), str(F.aircraft, 60).replaceAll(' ', '\u00a0')].filter(Boolean).join(', ')), ...stats([km && split(dist(km))], [min && [span(min), 'in the air'], late !== null && (Math.abs(late) > 4 ? [`${n0(Math.abs(late))} min`, late > 0 ? 'late' : 'early'] : ['On time', 'landing'])]));
  },
  music(d) {
    const M = track(d), tops = list(d.music?.topArtists).map(a => [str(a.name, 60), num(a.plays)]).filter(a => a[0]).slice(0, 3), h = periods(d.music?.hours, d.music?.hours?.since), unit = v => v === 1 ? 'hour' : 'hours'; if (!shows('music') || (!M && !tops.length && !h.length)) return null; let pic = null;
    if (M) { const box = el('i'), src = safe(M.artworkUrl, 'art'); if (src) photo(src); pic = el('div', 'cover', box, el('div', '', el('p', '', M.live ? "I'm playing" : `I last played${old(M.when) ? `, on ${niceDay(M.when)}` : ''}`), el('p', 'name' + (M.title.length > 30 ? ' long' : ''), linked(M.title, safe(M.url, 'music'))), M.by ? el('p', '', `by ${M.by}`) : null));
      paints.push(p => { const q = boxOf(box), s = q.w, im = art.get(src); if (im) return halftone(p, im, q, 14); const m = markInk(), o = m === SUN ? LAND : SUN; p.bare(q.x, q.y, s, s, s * .24); for (const [i, k] of [[m, 1], [o, .68], [m, .36]]) { if (k < 1) p.bare(q.x + s * (1 - k) / 2, q.y + s * (1 - k) / 2, s * k, s * k, s * k * .24); p.box(i, q.x + s * (1 - k) / 2, q.y + s * (1 - k) / 2, s * k, s * k, s * k * .24); } }); }
    return slab('music', 'Music', pic, tops.length ? el('ul', '', ...tops.map(([n, p]) => el('li', '', el('span', '', n), p ? el('span', 'n', many(p, 'play')) : null))) : null, ...stats(h.slice(0, 2).map(v => [n1(v[0]), `${unit(v[0])} ${v[1]}`])));
  },
  films(d) {
    const F = d.films, seen = list(F?.recent).filter(f => str(f.title)).slice(0, 4), count = num(F?.yearCount); if (!seen.length && !count) return null;
    const shots = seen.map(f => safe(f.posterUrl, 'poster')).filter(Boolean); shots.forEach(photo); const ready = shots.filter(s => art.get(s)); let row = null;
    if (ready.length) { row = el('div', 'pic posters', ...ready.map(() => el('i'))); paints.push(p => [...row.children].forEach((c, i) => halftone(p, art.get(ready[i]), boxOf(c), 8))); }
    const ul = el('ul', '', ...seen.map(f => { const r = num(f.rating), li = el('li', '', el('span', '', linked(str(f.title, 90), safe(f.url, 'film')))); if (r > 0 && r <= 5) { const i = el('i'); i.setAttribute('role', 'img'); i.setAttribute('aria-label', `${n1(r)} out of 5`); li.append(i); paints.push(p => { const q = boxOf(i), s = q.w / 5, z = s * .84; for (let k = 0; k < 5; k++) { const w = Math.min(1, r - k); if (w > .2) chip(p, q.x + k * s, q.y + (q.h - z) / 2, z * w, z); else p.box(markInk(), q.x + k * s + z * .36, q.y + q.h / 2 - z * .14, z * .28, z * .28, z * .08); } }); } return li; }));
    return slab('films', 'Films I watched', row, seen.length ? ul : null, ...stats([count && [n0(count), `${count === 1 ? 'film' : 'films'} in ${today().slice(0, 4)}`]]));
  },
  writing(d) {
    const P = d.writing, t = str(P?.title, 200), w = [[num(P?.words?.month), month(today())], [num(P?.words?.year), `in ${today().slice(0, 4)}`]].filter(v => v[0]).filter((v, i, a) => a.findIndex(q => q[0] === v[0]) === i); if (!shows('writing') || (!t && !w.length)) return null;
    return slab('writing', t ? 'My latest post' : 'Writing', t ? el('p', 'post' + (t.length > 60 ? ' long' : ''), linked(t, safe(P.url, 'blog'))) : null, t ? el('p', 'by', [isDay(P.publishedOn) ? niceDay(P.publishedOn) : '', str(P.publication, 100)].filter(Boolean).join(', ')) : null, ...stats(w.map(([v, l]) => [n0(v), `${v === 1 ? 'word' : 'words'} published ${l}`])));
  },
  code(d) {
    const C = d.code; if (!C) return null; const days = list(C.days).filter(x => isDay(x.date) && num(x.count) !== null).slice(-7), ref = days.at(-1)?.date || today(), rest = toDate(ref, C.month, C.year, num), w = num(C.week); if (w === null && !rest.length) return null;
    const top = Math.max(1, ...days.map(x => x.count)), unit = [1, 2, 3, 5, 10, 20, 50, 100].find(v => top / v <= 5) || 200;
    return slab('code', 'GitHub contributions', days.length > 1 ? columns(days.map(x => [x.date, x.count]), unit, n0, v => many(v, 'contribution')) : null, ...stats([w !== null && [n0(w), 'this week']], rest.map(([l, v]) => [n0(v), l])));
  },
};
/* The climb: a mountain of the height it matches, with a block of glass on its side at the height reached. The number stands at that height too. */
function mountain(d) {
  const C = d.climbed, v = [[num(C?.metres?.year), `in ${today().slice(0, 4)}`], [num(C?.metres?.month), month(today())]].find(q => q[0]); if (!shows('climbed') || !v) return null;
  const peak = str(C.peak?.name, 60) && num(C.peak?.metres) > 0 ? C.peak : null, up = /^mi/.test(config.units.distance) ? [3.28084, 'feet'] : [1, 'metres'], high = m => n0(m * up[0]), part = peak ? Math.max(.06, Math.min(1, v[0] / peak.metres)) : 1, tall = peak ? 1 : .34;
  const n = el('p', 'giant', high(v[0])), l = el('p', '', `${up[1]} climbed ${v[1]}`), words = el('div', 'height', el('p', 'about', 'About'), n, l), top = peak ? el('p', 'peak', el('span', '', str(peak.name, 60)), el('br'), `${high(peak.metres)} ${up[1]}`) : null, e = el('section', 'mountain', words, top); let K = null, bead = null;
  const small = () => W < 620;
  e.set = () => {
    const b = boxOf(e), x = small() ? W * .56 : W * .7, foot = b.y + b.h, head = b.y + (small() ? 300 : 140), H1 = (foot - head) * tall, y = foot - H1; K = { b, x, y, foot, L: small() ? W * .72 : W * .4, R: small() ? W * .6 : W * .36, H1 };
    const z = small() ? 54 : 92, q = part * .985, cx = x - K.L * (1 - q) * .97, cy = foot - H1 * q; bead = { x: cx - z / 2, y: cy - z * .72, w: z, h: z, r: z * .3, bevel: z * .3, body: .1, zoom: .85 };
    if (top) { top.style.left = Math.min(x + (small() ? 34 : 64), W - 16 - top.offsetWidth) - b.x + 'px'; const t = y - b.y - 26; top.style.top = (parseFloat(top.style.left) + b.x < bead.x + z + 8 ? Math.min(t, bead.y - b.y - top.offsetHeight - 10) : t) + 'px'; }
    if (!small()) { const h = words.offsetHeight; words.style.top = Math.max(0, Math.min(b.h - h - 40, cy - b.y - n.offsetTop - n.offsetHeight * .55)) + 'px'; } else words.style.top = '0px';
  };
  e.glass = () => bead ? [bead] : []; live.push(e);
  paints.push(p => {
    if (!K) return; const { x, y, foot, L, R, H1 } = K, c = p.x, rnd = i => { const s = Math.sin(i * 127.1 + str(peak?.name).length * 31.7) * 43758.5; return s - Math.floor(s) - .5; }, inks = { far: ['sky', .3], face: ['land', .5], shade: ['land', 1], ...inkset.peak };
    const edge = (x1, y1, x2, y2, rough, seed, n = 5) => { let a = [[x1, y1], [x2, y2]]; for (let k = 0; k < n; k++) { const o = [a[0]]; for (let i = 1; i < a.length; i++) { const [px, py] = a[i - 1], [qx, qy] = a[i], s = rough / 1.9 ** k; o.push([(px + qx) / 2 + rnd(seed + k * 50 + i) * s * .5, (py + qy) / 2 + rnd(seed + 9 + k * 50 + i) * s], a[i]); } a = o; } return a; };
    const fill = ([ink, t], pts) => { p.ink(INKS[ink], t); c.beginPath(); pts.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](...q)); c.closePath(); c.fill(); }, cut = pts => { c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.beginPath(); pts.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](...q)); c.closePath(); c.fill(); };
    c.save(); c.beginPath(); c.rect(0, K.b.y - 40, W, foot - K.b.y + 40); c.clip();
    const back = [[-20, foot], ...edge(-20, foot - H1 * .16, W * .2, foot - H1 * .38, H1 * .1, 300), ...edge(W * .2, foot - H1 * .38, W * .46, foot - H1 * .22, H1 * .12, 340), ...edge(W * .46, foot - H1 * .22, W * .92, foot - H1 * .56, H1 * .12, 380), ...edge(W * .92, foot - H1 * .56, W + 20, foot - H1 * .44, H1 * .08, 420), [W + 20, foot]]; fill(inks.far, back);
    const left = edge(x - L, foot, x, y, H1 * .07, 1), right = edge(x, y, x + R, foot, H1 * .1, 40), spine = edge(x, y, x - L * .06, foot, H1 * .26, 80); cut([...left, ...right]); fill(inks.face, [...left, ...right]); cut([...right, ...[...spine].reverse()]); fill(inks.shade, [...right, ...[...spine].reverse()]);
    if (peak && !small()) { const z = 7, y0 = bead.y + bead.h * .72, x0 = boxOf(n).x + boxOf(n).w + 26; p.ink(markInk(), 1); for (let q = x0; q < bead.x - 12; q += 20) p.box(markInk(), q, y0 - z / 2, z, z, 2); }
    c.restore();
  });
  return e;
}
/* Tabs, squeezed thinner the more there are, the way a browser does it. A new row starts once they'd be too thin to see. */
function tabs(d) {
  const n = num(d.tabs?.open); if (!shows('tabs') || !(n > 0)) return null; const bar = el('div', 'bar'), e = el('section', 'tabs', el('p', 'giant', n0(n)), el('p', '', n === 1 ? 'tab open' : `tabs open${old(dayOf(d.tabs.updatedAt)) ? ` on ${niceDay(d.tabs.updatedAt)}` : ''}`), bar); let front = null;
  const sizes = () => { const b = boxOf(bar), k = Math.min(n, 1500), rows = Math.min(6, Math.max(1, Math.ceil(k * (W < 620 ? 6 : 7) / W))), each = Math.ceil(k / rows); return { b, k, rows, each, h: b.h / rows, w: Math.min(W / each, 210) }; };
  e.set = () => { bar.style.height = Math.min(6, Math.max(1, Math.ceil(Math.min(n, 1500) * (W < 620 ? 6 : 7) / W))) * (W < 620 ? 64 : 104) + 'px'; }; e.glass = () => { const { b, each, h, w, rows } = sizes(), z = W < 620 ? 84 : 150, i = Math.floor(each * .62); front = { x: Math.min(W - z - 20, i * w), y: b.y + (rows - 1) * h - 12, w: z, h: h + 60, r: 20, bevel: 18, body: .2, zoom: .9 }; return [front]; }; live.push(e);
  paints.push(p => { const { b, k, each, h, w } = sizes(), g = Math.min(3, w * .22); for (let i = 0; i < k; i++) { const row = Math.floor(i / each), x = (i % each) * w, y = b.y + row * h; p.bare(x + g / 2, y + 10, w - g, h - 10, [Math.min(16, w * .3), Math.min(16, w * .3), 0, 0]); const c = p.ink(i % 2 ? INKS[inkset.tabs?.[1] || 'sun'] : INKS[inkset.tabs?.[0] || 'sky'], 1); c.beginPath(); c.roundRect(x + g / 2, y + 10, w - g, h - 10, [Math.min(16, w * .3), Math.min(16, w * .3), 0, 0]); c.fill(); } });
  return e;
}
/* Just the numbers, straight on the paper */
function figures(d) {
  const M = shows('meetings') ? d.meetings : null, mr = M && (dayOf(M.updatedAt) || today()), m = M && [[M.week, old(mr) ? `in the week to ${niceDay(mr)}` : 'this week'], [M.month, month(mr)], [M.year, `in ${mr.slice(0, 4)}`]].find(([v]) => num(v?.count) !== null), out = [];
  const w = shows('dictated') && tally(d.dictated?.words, d.dictated?.since), c = shows('claude') && tally(d.claude?.messages, d.claude?.since);
  if (w) out.push([n0(w[0]), `${w[0] === 1 ? 'word' : 'words'} dictated ${w[1]}`]); if (c) out.push([n0(c[0]), `${c[0] === 1 ? 'message' : 'messages'} to Claude Code ${c[1]}`]); if (m) { out.push([n0(m[0].count), `${m[0].count === 1 ? 'meeting' : 'meetings'} ${m[1]}`]); if (num(m[0].hours) !== null) out.push([n1(m[0].hours), `${m[0].hours === 1 ? 'hour' : 'hours'} in meetings ${m[1]}`]); }
  return out.length ? el('div', 'figures', ...out.map(([n, l]) => el('p', '', el('span', 'big', n), ' ', el('span', '', l)))) : null;
}
const row = (...a) => { a = a.filter(Boolean); return a.length ? el('div', 'row' + a.length, ...a) : null; };
const chapter = (id, title, ...kids) => { kids = kids.filter(Boolean); return kids.length ? el('section', 'chapter ' + id, el('h2', '', title), ...kids) : null; };
const part = (id, d) => shows(id) ? PART[id](d) : null;
const chapters = d => [
  chapter('moving', 'Moving', theMap(), mountain(d), row(part('steps', d), part('flights', d))),
  chapter('making', 'Making', row(part('writing', d), part('code', d)), figures(d)),
  chapter('taking', 'Taking in', row(part('music', d), part('films', d)), tabs(d)),
];
/* Covers and posters go through the same halftone as everything else. They have to allow it (CORS); if not, they're left out. */
function photo(src) { if (art.has(src)) return; art.set(src, null); const im = new Image(); im.crossOrigin = 'anonymous'; im.referrerPolicy = 'no-referrer'; im.onload = () => { art.set(src, im); remake(); }; im.src = src; }
function halftone(p, im, q, r) {
  const n = 160, c = document.createElement('canvas'); c.width = n; c.height = Math.round(n * q.h / q.w); const x = c.getContext('2d'), k = Math.max(n / im.width, c.height / im.height); x.drawImage(im, (n - im.width * k) / 2, (c.height - im.height * k) / 2, im.width * k, im.height * k);
  let g; try { g = x.getImageData(0, 0, n, c.height); } catch { return; } const v = []; for (let i = 0; i < g.data.length; i += 4) v.push(g.data[i] * .3 + g.data[i + 1] * .59 + g.data[i + 2] * .11); const s = v.slice().sort((a, b) => a - b), lo = s[Math.floor(s.length * .04)], hi = Math.max(lo + 30, s[Math.floor(s.length * .96)]);
  v.forEach((t, i) => { g.data[i * 4] = 255 * Math.max(0, Math.min(1, 1 - (t - lo) / (hi - lo))); g.data[i * 4 + 1] = 255; g.data[i * 4 + 2] = g.data[i * 4]; g.data[i * 4 + 3] = 255; }); x.putImageData(g, 0, 0);
  p.bare(q.x, q.y, q.w, q.h, r); const z = p.x; z.save(); z.beginPath(); z.roundRect(q.x, q.y, q.w, q.h, r); z.clip(); z.globalCompositeOperation = 'source-over'; z.drawImage(c, q.x, q.y, q.w, q.h); z.restore();
}
/* ---------- The foot of the page. It lies still under the sheet, and lifting the sheet uncovers it ---------- */
function foot(d) {
  const used = { weather: weatherNow(d), steps: d.steps, flights: d.flights?.latest || flying() || $('.map'), map: $('.map'), centre: $('.map') && Object.values(years).some(y => num(y.centre?.lat) !== null), climbed: $('.mountain .peak'), dictated: tally(d.dictated?.words, d.dictated?.since), claude: tally(d.claude?.messages, d.claude?.since), music: d.music, films: d.films, meetings: d.meetings, granola: shows('meetings') && list(d.meetings?.sources).includes('granola'), writing: d.writing, code: d.code, type: true };
  const web = u => { try { return new URL(u).protocol === 'https:' ? u : null; } catch { return null; } }, ul = el('dl', 'credits');
  for (const s of list(config.sources)) if (used[s.for] && (s.for === 'map' || s.for === 'type' || s.for === 'granola' || shows(s.for))) ul.append(el('div', '', el('dt', '', str(s.what, 40)), ...list(s.links).map(([t, u]) => el('dd', '', linked(str(t, 60), web(u))))));
  const t = dayOf(d.updatedAt), last = el('div', 'last'); if (d.sample) last.append(el('p', '', 'Sample data. None of this is real.')); if (t) last.append(el('p', '', old(t) ? `Last updated on ${niceDay(t)}, so things may have moved on.` : `Updated on ${niceDay(t)}`));
  try { const u = new URL(config.homeUrl, location.href); if (/^https?:$/.test(u.protocol)) { const a = el('a', '', u.hostname); a.href = u.href; last.append(el('p', '', a)); } } catch {}
  end.textContent = ''; end.append(el('canvas'), el('h2', '', 'Acknowledgements and sources'), ul, last); end.firstChild.setAttribute('aria-hidden', 'true');
}
/* It's pinned to the bottom of the window. One that's taller than the window is pinned by its top instead, so all of it can be read. */
const pin = () => end.style.setProperty('--sink', Math.min(0, innerHeight - end.offsetHeight) + 'px');
/* Printed on the same press just before the sheet is, then copied across: nothing on it moves */
function inkFoot() {
  const c = end.querySelector('canvas'), w = end.clientWidth, h = end.offsetHeight, all = { x: 0, y: 0, w, h }, keep = paints, sheetW = W; if (!c || !h) return; base = end; paints = [p => { const [k, o] = inkset.foot || ['land', 'sun']; p.box(INKS[k], 0, 0, w, h, 0); if (w > 1079) p.disc(INKS[o], w * .87, h, h * .34); }];
  try { if (press.gl) { press.size(w, h); const [a, b] = draw(all); press.plate(0, a); press.plate(1, b); press.print(all); press.show(all, []); c.width = press.w; c.height = press.h; c.getContext('2d').drawImage(canvas, 0, 0); end.classList.add('inked'); } } finally { base = sheet; paints = keep; W = sheetW; }
}
/* The browser thinks a link under the sheet is already in view, so when one gets the keyboard the sheet moves off it */
end.addEventListener('focusin', e => {
  const q = e.target.getBoundingClientRect(), f = end.getBoundingClientRect(), o = q.top - f.top, H = sheet.offsetHeight, room = innerHeight; if (q.top > sheet.getBoundingClientRect().bottom + 8 && q.bottom < room - 8) return;
  scrollTo({ top: Math.max(H - Math.max(0, room - f.height) - o + 24, H + o + q.height + 24 - room), behavior: 'instant' });
});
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
  W = root.clientWidth; for (const e of page.querySelectorAll('.big')) { e.style.fontSize = ''; const k = e.parentElement.clientWidth - 2 * parseFloat(getComputedStyle(e.parentElement).paddingLeft); if (!e.closest('.pic') && e.scrollWidth > k + 1) e.style.fontSize = parseFloat(getComputedStyle(e).fontSize) * k / e.scrollWidth + 'px'; } YEAR.set(); fitPlace(); for (const e of live) e.set(); pin(); H = Math.ceil(page.offsetHeight); glass = [...page.querySelectorAll('.glass')].map(e => pane(e, e.matches('.pill') ? { body: .2 } : e.matches('.slab') ? { body: .34, zoom: 1, bevel: W < 620 ? 18 : 30 } : {})); for (const e of live) glass.push(...e.glass()); if (inkset.stains) glass.filter(g => !g.lens && !g.el?.matches('.pill')).forEach((g, i) => { g.tint = inkset.stains[i % inkset.stains.length]; }); for (const g of glass) if (g.like) g.tint = glass.find(q => q.el === g.like)?.tint; if (inkset.body != null) for (const g of glass) if (!g.lens) g.body = inkset.body;
  glass.push(...YEAR.glass());
}
const ALL = () => ({ x: 0, y: 0, w: W, h: H });
function ink() {
  if (!press.start()) return flat(); inkFoot(); press.size(W, H); press.plates = null; const [a, b] = draw(ALL()); press.plate(0, a); press.plate(1, b); a.width = b.width = 0;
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
const REACH = .4; // how far of the way it goes, 0 to 1
const point = (x, y) => { if (calm.matches) return; const [a, b] = resting(); aim.x = a + (x - a) * REACH; aim.y = b + (y - b) * REACH; if (!shining) shining = requestAnimationFrame(shine); };
const resting = () => [W * .16 + scrollY * .2, scrollY - innerHeight * .25];
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse = [e.clientX, e.clientY]; point(mouse[0], mouse[1] + scrollY); } }, { passive: true });
addEventListener('scroll', () => mouse ? point(mouse[0], mouse[1] + scrollY) : point(...resting()), { passive: true });
document.documentElement.addEventListener('pointerleave', () => { mouse = null; point(...resting()); });

/* No WebGL: the same plates laid flat, with panes drawn in CSS */
function flat() {
  root.classList.add('flat'); const x = canvas.getContext('2d'); if (!x) return; const k = press.k = Math.min(1.5, 8192 / H, Math.sqrt(12e6 / (W * H))), [a] = draw(ALL()); canvas.width = a.width; canvas.height = a.height; canvas.style.cssText = `width:${W}px;height:${H}px`; const c = inkset, P = rgb(c.paper); x.fillStyle = c.paper; x.fillRect(0, 0, a.width, a.height); x.globalCompositeOperation = 'multiply';
  [c.sky, c.sun, c.land].forEach((h, i) => { const t = document.createElement('canvas'); t.width = a.width; t.height = a.height; const y = t.getContext('2d'); y.drawImage(a, 0, 0); y.globalCompositeOperation = 'multiply'; y.fillStyle = only1(i, 1); y.fillRect(0, 0, t.width, t.height); const g = y.getImageData(0, 0, t.width, t.height), D = g.data, v = rgb(h).map((q, j) => Math.min(1, q / P[j]) * 255); for (let j = 0; j < D.length; j += 4) { D[j + 3] = D[j + i]; D[j] = v[0]; D[j + 1] = v[1]; D[j + 2] = v[2]; } y.globalCompositeOperation = 'source-over'; y.putImageData(g, 0, 0); x.drawImage(t, 0, 0); });
  x.globalCompositeOperation = 'source-over'; x.strokeStyle = c.ink; x.lineWidth = 3 * k; for (const g of glass) if (g.lens) { x.beginPath(); x.roundRect(g.x * k, g.y * k, g.w * k, g.h * k, g.r * k); x.stroke(); }
}
/* A sheet of grain for words when there's no shader to wear them */
function grain() { const c = document.createElement('canvas'); c.width = c.height = 180; const x = c.getContext('2d'), g = x.createImageData(180, 180); for (let i = 3; i < g.data.length; i += 4) g.data[i] = Math.random() < .13 ? 90 : 255; x.putImageData(g, 0, 0); root.style.setProperty('--grain', `url(${c.toDataURL()})`); }

function remake() {
  paints = []; live = []; page.textContent = ''; page.append(...[first(data), YEAR.make(), ...chapters(data)].filter(Boolean)); const low = $('.taking'); if (low && inkset.low?.[2]) paints.unshift(p => { const b = boxOf(low), [k, , t] = inkset.low; p.disc(INKS[k], W < 620 ? W * .9 : W * .5, b.y + (W < 620 ? 420 : 420), W < 620 ? W * .5 : W * .27, t); });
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
  inkset = config.palettes[(+ask.get('palette') || +config.palette || 1) - 1] || config.palettes[0]; for (const k of ['ink', 'sky', 'sun', 'land', 'glass', 'paper']) root.style.setProperty('--' + k, inkset[k]); $('meta[name=theme-color]').content = inkset.paper;
  if (config.title) document.title = config.title; if (config.description) $('meta[name=description]').content = config.description;
  grain(); await Promise.all([read(), ...['500 40px Sentient', '600 16px "Familjen Grotesk"'].map(f => document.fonts.load(f).catch(() => {}))]); W = root.clientWidth; [aim.x, aim.y] = resting(); remake(); await document.fonts.ready; if (page.querySelector('.place')) document.fonts.addEventListener('loadingdone', () => { layout(); ink(); });
  let w = root.clientWidth, h = innerHeight, wait = 0; addEventListener('resize', () => { pin(); clearTimeout(wait); wait = setTimeout(() => { if (root.clientWidth === w && Math.abs(innerHeight - h) < 140) return; w = root.clientWidth; h = innerHeight; layout(); ink(); }, 120); });
  setInterval(() => { if (document.hidden || data.sample) return; const s = $('.say'); if (!s) return; const f = flying(), set = (e, t) => { if (e && e.textContent !== t) { e.textContent = t; return true; } };
    if (started !== !!f) { started = !!f; return remake(); }
    if (!f) { if (set(s, s.textContent.replace(/\d\d:\d\d/, clock()))) again([s]); return; }
    const c = $('.left'), [a, , b] = c.children; if (set(a, span(f.left)) | set(b, `${span(f.gone)} in so far`)) again([c]); }, 3e4); let started = !!flying();
  setInterval(async () => { if (document.hidden || data.sample) return; const was = JSON.stringify(data); await read(); if (JSON.stringify(data) !== was) remake(); }, 6e5);
}
start();
})();
