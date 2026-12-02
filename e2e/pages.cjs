// GitHub Pages build checks: tools/build-pages.mjs must produce a clean, self-contained _site that works under a project subpath.
// A fixed fake URL is used so these tests never depend on the real GitHub account.
const fs = require('fs'), path = require('path'), os = require('os'), { spawnSync } = require('child_process');
const { start, check, done } = require('./lib.cjs');
const REPO = path.resolve(__dirname, '..');
const SITE = 'https://example.github.io/Abusekhovillage/';
const OG = SITE + 'assets/img/og-image.jpg';
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const build = (env = {}, src) => {
  const out = tmp('pages-out-');
  const r = spawnSync('node', [path.join(REPO, 'tools/build-pages.mjs')], { encoding: 'utf8', env: { ...process.env, SITE_URL: SITE, OUT_DIR: out, SITE_INDEXABLE: '', ...(src ? { SRC_DIR: src } : {}), ...env } });
  return { out, code: r.status, stderr: (r.stderr || '') + (r.stdout || '') };
};
const walk = (d, base = d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name), base) : [path.relative(base, path.join(d, e.name))]);
const read = (out, f) => { try { return fs.readFileSync(path.join(out, f), 'utf8'); } catch { return ''; } };
const meta = (html, attr, key) => { const m = new RegExp(`<meta[^>]*${attr}="${key}"[^>]*content="([^"]*)"|<meta[^>]*content="([^"]*)"[^>]*${attr}="${key}"`).exec(html); return m ? (m[1] ?? m[2]) : null; };
const urlsIn = (html) => { const out = []; for (const m of html.matchAll(/\b(?:href|src|srcset|imagesrcset|poster)="([^"]*)"/g)) { if (/srcset/.test(m[0].split('=')[0])) m[1].split(',').forEach((x) => out.push(x.trim().split(/\s+/)[0])); else out.push(m[1]); } return out.filter(Boolean); };
const EXTERNAL_OK = /^https:\/\/(facebook\.com|instagram\.com|wa\.me|www\.google\.com\/maps)/;

(async () => {
  // ---------- default build: hidden from search engines ----------
  const b = build();
  check('build succeeds', b.code === 0, b.stderr.slice(0, 300));
  const out = b.out;
  const must = ['index.html', '404.html', 'robots.txt', '.nojekyll', 'assets/css/tokens.css', 'assets/css/motion.css', 'assets/js/main.js', 'assets/img/favicon.svg', 'assets/img/og-image.jpg', 'assets/img/photos/hero-1920.webp', 'assets/img/photos/hero-portrait-720.webp', 'assets/fonts/caveat-brush-latin.woff2'];
  check('_site has the page, 404, robots.txt, .nojekyll and every asset the page needs', must.every((f) => fs.existsSync(path.join(out, f))), 'missing: ' + must.filter((f) => !fs.existsSync(path.join(out, f))).join(', '));
  const files = fs.existsSync(out) ? walk(out) : [];
  const dev = files.filter((f) => /(^|\/)(e2e|tests|tools|node_modules|\.git|\.github|\.superpowers|_site)\//.test(f) || /(^|\/)(package(-lock)?\.json|README\.md|CREDITS\.md|manifest\.json)$/.test(f) || /\.(md|cjs|mjs)$/.test(f));
  check('no developer files are published (tests, tools, package.json, README, credits, manifest, scripts)', files.length > 20 && dev.length === 0, dev.slice(0, 5).join(', '));
  const idx = read(out, 'index.html');
  check('default build hides the site from search engines (noindex, nofollow)', meta(idx, 'name', 'robots') === 'noindex, nofollow' && (idx.match(/name="robots"/g) || []).length === 1, String(meta(idx, 'name', 'robots')));
  check('robots.txt blocks crawling and there is no sitemap while hidden', /User-agent: \*\s*Disallow: \//.test(read(out, 'robots.txt')) && !fs.existsSync(path.join(out, 'sitemap.xml')));

  // ---------- absolute URLs for sharing and search ----------
  const canon = /<link rel="canonical" href="([^"]*)"/.exec(idx);
  check('canonical, og:url, og:image and twitter:image are absolute URLs under the site', !!canon && canon[1] === SITE && meta(idx, 'property', 'og:url') === SITE && meta(idx, 'property', 'og:image') === OG && meta(idx, 'name', 'twitter:image') === OG, JSON.stringify({ canon: canon && canon[1], url: meta(idx, 'property', 'og:url'), img: meta(idx, 'property', 'og:image'), tw: meta(idx, 'name', 'twitter:image') }));
  let ld = null; try { ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(idx)[1]); } catch {}
  check('JSON-LD url and image are absolute', !!ld && ld.url === SITE && ld.image === OG, JSON.stringify(ld && { url: ld.url, image: ld.image }));

  // ---------- every link resolves to a published file ----------
  const toFile = (u) => u.startsWith(SITE) ? u.slice(SITE.length).split(/[?#]/)[0] || 'index.html' : (/^[a-z]+:|^\/\/|^#/i.test(u) ? null : u.split(/[?#]/)[0]);
  const broken = [];
  for (const page of ['index.html', '404.html']) for (const u of urlsIn(read(out, page))) {
    if (/^(#|mailto:|tel:|data:|javascript:)/.test(u)) continue;
    if (/^https?:\/\//.test(u) && !u.startsWith(SITE)) { if (!EXTERNAL_OK.test(u)) broken.push(`${page}: unexpected external ${u}`); continue; }
    if (u.startsWith('/')) { broken.push(`${page}: root-relative ${u} breaks under a project subpath`); continue; }
    const f = toFile(u); if (f && !fs.existsSync(path.join(out, f))) broken.push(`${page}: ${u} -> missing`);
  }
  check('every href/src/srcset in the pages resolves to a published file (no root-relative URLs)', files.length > 20 && broken.length === 0, broken.slice(0, 4).join(' | '));
  const nf = read(out, '404.html');
  check('404.html is a branded page: title, noindex, absolute stylesheet and home link', /<title>[^<]+<\/title>/.test(nf) && /noindex/.test(nf) && new RegExp(`href="${SITE.replace(/[.]/g, '\\.')}assets/css/`).test(nf) && nf.includes(`href="${SITE}"`));

  // ---------- go-live switch ----------
  const live = build({ SITE_INDEXABLE: 'true' });
  const lidx = read(live.out, 'index.html'), lrobots = read(live.out, 'robots.txt'), lmap = read(live.out, 'sitemap.xml');
  check('SITE_INDEXABLE=true allows indexing: robots meta, permissive robots.txt and a sitemap that lists the site', live.code === 0 && meta(lidx, 'name', 'robots') === 'index, follow' && !/noindex/.test(lidx) && /Allow: \//.test(lrobots) && !/Disallow: \/\s*$/m.test(lrobots) && lrobots.includes(`Sitemap: ${SITE}sitemap.xml`) && lmap.includes(`<loc>${SITE}</loc>`), live.stderr.slice(0, 200));

  // ---------- custom domain and loud failure ----------
  const src = tmp('pages-src-'); fs.copyFileSync(path.join(REPO, 'index.html'), path.join(src, 'index.html')); fs.cpSync(path.join(REPO, 'assets'), path.join(src, 'assets'), { recursive: true }); fs.writeFileSync(path.join(src, 'CNAME'), 'www.example.com\n');
  const cn = build({}, src);
  check('a CNAME file in the repo root is published (custom domain support)', cn.code === 0 && read(cn.out, 'CNAME').trim() === 'www.example.com', cn.stderr.slice(0, 200));
  fs.writeFileSync(path.join(src, 'index.html'), fs.readFileSync(path.join(src, 'index.html'), 'utf8').replace(/<meta property="og:image"[^>]*>\n?/, ''));
  const bad = build({}, src);
  check('the build fails loudly (non-zero, names the missing tag) if index.html loses a tag it must rewrite', bad.code !== 0 && /og:image/.test(bad.stderr), `code ${bad.code}: ${bad.stderr.slice(0, 160)}`);

  // ---------- real browser, served from a project subpath ----------
  const { base, browser, close } = await start({ root: out, basePath: '/Abusekhovillage' });
  const errors = [], bad4xx = [];
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) bad4xx.push(`${r.status()} ${r.url().replace(/^http:\/\/127\.0\.0\.1:\d+/, '')}`); });
  await page.goto(base + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
  check('under /Abusekhovillage/ nothing 404s (no root-relative URL slipped in)', bad4xx.length === 0, bad4xx.slice(0, 4).join(' | '));
  check('under /Abusekhovillage/ fonts and the hero photo load', await page.evaluate(async () => { await document.fonts.ready; const h = document.querySelector('.hero img'); return ['400 1em "Caveat Brush"', '400 1em "DM Sans"', '600 1em "Fraunces"'].every((f) => document.fonts.check(f)) && h.naturalWidth > 0; }));
  check('the live page carries the noindex tag and its canonical URL', await page.evaluate((s) => document.querySelector('meta[name="robots"]').content === 'noindex, nofollow' && document.querySelector('link[rel="canonical"]').href === s, SITE));
  await page.fill('#wedding-guests', '120'); await page.selectOption('#wedding-service', 'ceremony-reception'); await page.fill('#wedding-date', '2031-02-01');
  await page.locator('form[data-kind="wedding"] button[type=submit]').click(); await page.waitForTimeout(700);
  check('under /Abusekhovillage/ the booking bar works end to end (summary appears with the message)', await page.locator('[data-booking-summary]').isVisible() && /Ceremony and reception/.test(await page.inputValue('#booking-message')));
  const r404 = await page.request.get(base.replace('/Abusekhovillage', '') + '/assets/css/tokens.css'); // proves the subpath simulation is strict
  check('the subpath server really is strict (a root-level asset URL returns 404)', r404.status() === 404);
  check('no JS or console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await close(); done();
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
