// Local preview. Serves the repo and the data functions, with nothing sent to Netlify.
//   npm run now                  nothing connected: honest nulls
//   npm run now -- --sample      invented data (or --sample=flying)
// It takes data at /now/ingest with the token "local-preview-token-not-a-secret-000".
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleData, handleIngest } from '../../netlify/functions/now-lib/app.mjs';
import { memoryStore } from '../../netlify/functions/now-lib/store.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const sample = process.argv.find(a => a.startsWith('--sample'));
const port = Number(process.env.PORT) || 8787;
const store = memoryStore();
const env = { ...process.env, NOW_INGEST_TOKEN: 'local-preview-token-not-a-secret-000' };
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.pdf': 'application/pdf' };

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (sample && pathname === '/now/data.json') return file(res, join(root, `now/data/sample${sample.includes('flying') ? '-flying' : ''}.json`));
  const handler = { '/now/data.json': handleData, '/now/ingest': handleIngest }[pathname];
  if (handler) {
    const config = JSON.parse(await readFile(join(root, 'now/config.json'), 'utf8'));
    const body = ['GET', 'HEAD'].includes(req.method) ? undefined : req;
    const r = await handler(new Request('http://localhost' + req.url, { method: req.method, headers: req.headers, body, duplex: 'half' }), { store, now: Date.now(), env, fetch, config });
    res.writeHead(r.status, Object.fromEntries(r.headers));
    return res.end(Buffer.from(await r.arrayBuffer()));
  }
  const path = join(root, normalize(decodeURIComponent(pathname)));
  if (!path.startsWith(root) || pathname.split('/').some(p => p.startsWith('.'))) return res.writeHead(404).end();
  const found = await stat(path).catch(() => null), index = found?.isDirectory() && join(path, 'index.html');
  if (found && (!index || await stat(index).catch(() => null))) return file(res, index || path);
  // The page is also at / when nothing else is, and a year is at /2026 or /now/2026.
  return /^\/(now\/)?(20\d\d\/?)?$/.test(pathname) ? file(res, join(root, 'now/index.html')) : res.writeHead(404).end('Not found');
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/now/${sample ? ' with invented data' : ''}`));

async function file(res, path) {
  const body = await readFile(path).catch(() => null);
  if (!body) return res.writeHead(404).end('Not found');
  res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
}
