// Serves _site at /Abusekhovillage/ on http://localhost:8081/Abusekhovillage/, the same way GitHub Pages will serve it.
// Run: npm run preview:pages      (builds first)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(process.env.OUT_DIR || '_site');
const BASE = process.env.BASE_PATH || '/Abusekhovillage';
const PORT = Number(process.env.PORT || 8081);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml' };

http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === BASE) { res.writeHead(301, { location: BASE + '/' }); return res.end(); }
  const notFound = () => { res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' }); res.end(fs.existsSync(path.join(OUT, '404.html')) ? fs.readFileSync(path.join(OUT, '404.html')) : 'Not found'); };
  if (!p.startsWith(BASE + '/')) return notFound();
  p = p.slice(BASE.length); if (p.endsWith('/')) p += 'index.html';
  const file = path.join(OUT, p);
  if (!file.startsWith(OUT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return notFound();
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`Previewing ${OUT}\n  http://localhost:${PORT}${BASE}/`));
