// Tiny static server + browser launcher shared by the e2e checks.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = process.env.SITE_ROOT ? path.resolve(process.env.SITE_ROOT) : path.resolve(__dirname, '..');
// CSP=1 serves a strict policy modelled on the artifact viewer's (own files, data: fonts/images, no third-party hosts).
const CSP = "default-src 'none'; script-src 'self' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml', '.jpg': 'image/jpeg' };

// start({ root, basePath }) overrides SITE_ROOT / BASE_PATH. basePath serves the site under a subpath, e.g. '/Abusekhovillage',
// which is how a GitHub Pages project site is really hosted; requests outside it get a 404.
async function start(opts = {}) {
  const siteRoot = opts.root ? path.resolve(opts.root) : ROOT;
  const BASE = (opts.basePath ?? process.env.BASE_PATH ?? '').replace(/\/$/, '');
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (BASE) { if (p === BASE) { res.writeHead(301, { location: BASE + '/' }); return res.end(); } if (!p.startsWith(BASE + '/')) { res.writeHead(404); return res.end('nf'); } p = p.slice(BASE.length); }
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(siteRoot, p);
    if (!file.startsWith(siteRoot) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    const type = TYPES[path.extname(file)] || 'application/octet-stream';
    const extra = process.env.CSP ? { 'content-security-policy': CSP } : {};
    // GZIP=1 serves text assets compressed, like any real host (Lighthouse on an uncompressed dev server over-penalises CSS bytes).
    if (process.env.GZIP && /^(text\/|image\/svg|application\/json)/.test(type)) { const body = require('zlib').gzipSync(fs.readFileSync(file)); res.writeHead(200, { 'content-type': type, 'content-encoding': 'gzip', 'content-length': body.length, ...extra }); return res.end(body); }
    res.writeHead(200, { 'content-type': type, 'content-length': fs.statSync(file).size, ...extra });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}${BASE}`;
  const browser = await chromium.launch();
  return { base, browser, close: async () => { await browser.close(); server.close(); } };
}

let failures = 0;
function check(name, ok, detail = '') { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  -> ' + detail}`); if (!ok) failures++; }
function done() { console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed'); process.exit(failures ? 1 : 0); }
module.exports = { start, check, done };
