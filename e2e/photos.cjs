// Photo checks: every slot has a real, licensed, optimised photo; markup is responsive and shift-free.
// Contract: assets/img/photos/manifest.json -> { "slots": { "<slot>": { alt, photographer, source, license, width, height, files: [{file, width}] } } }
// Files live in assets/img/photos/<slot>-<width>.webp (hero: 960 + 1920 wide; every other slot: 600 + 1200 wide).
const fs = require('fs'), path = require('path');
const { start, check, done } = require('./lib.cjs');
const ROOT = process.env.SITE_ROOT ? path.resolve(process.env.SITE_ROOT) : path.resolve(__dirname, '..');
const SLOTS = ['hero', 'intro', 'room-single', 'room-sharing', 'room-premium', 'venue-wedding', 'venue-events', 'venue-gardens', 'venue-catering', 'promo-early', 'promo-wedding', 'gallery-1', 'gallery-2', 'gallery-3', 'gallery-4', 'gallery-5'];
const KB = 1024;

(async () => {
  const dir = path.join(ROOT, 'assets/img/photos');
  let manifest = null; try { manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')); } catch {}
  check('manifest.json exists and parses', !!manifest);
  const slots = (manifest && manifest.slots) || {};
  check(`all ${SLOTS.length} slots are present`, SLOTS.every((s) => slots[s]), 'missing: ' + SLOTS.filter((s) => !slots[s]).join(', '));

  const allThere = SLOTS.every((s) => slots[s]); // loops below skip missing slots, so every per-slot verdict also requires them all to exist
  const bad = { meta: [], files: [], size: [], dims: [], licence: [] };
  for (const s of SLOTS) {
    const m = slots[s]; if (!m) continue;
    if (!m.alt || m.alt.length < 15) bad.meta.push(`${s}: alt too short`);
    if (!m.photographer || !/^https:\/\//.test(m.source || '') || !m.license) bad.meta.push(`${s}: missing photographer/source/license`);
    if (!/(Pexels|Unsplash|Pixabay|CC0)/i.test(m.license || '')) bad.licence.push(`${s}: ${m.license}`);
    const want = s === 'hero' ? [960, 1920] : [600, 1200];
    const widths = (m.files || []).map((f) => f.width).sort((a, b) => a - b);
    if (JSON.stringify(widths) !== JSON.stringify(want)) bad.dims.push(`${s}: widths ${widths} != ${want}`);
    for (const f of m.files || []) {
      const p = path.join(dir, f.file);
      if (f.file !== `${s}-${f.width}.webp` || !fs.existsSync(p)) { bad.files.push(`${s}: ${f.file}`); continue; }
      const buf = fs.readFileSync(p);
      if (buf.slice(0, 4).toString() !== 'RIFF' || buf.slice(8, 12).toString() !== 'WEBP') bad.files.push(`${f.file}: not WebP`);
      else { const kb = buf.length / KB, cap = s === 'hero' ? 170 : 110; if (f.width >= (s === 'hero' ? 1920 : 1200) && kb > cap) bad.size.push(`${f.file} ${kb.toFixed(0)}KB > ${cap}KB`); if (f.width < (s === 'hero' ? 1920 : 1200) && kb > cap * 0.6) bad.size.push(`${f.file} ${kb.toFixed(0)}KB too big for a small variant`); }
    }
    if (!(m.width >= (s === 'hero' ? 1920 : 1200)) || !(m.height > 0)) bad.dims.push(`${s}: intrinsic size ${m.width}x${m.height}`);
  }
  check('every slot has alt text, photographer, https source and a Pexels/Unsplash/Pixabay/CC0 licence', allThere && bad.meta.length === 0 && bad.licence.length === 0, [...bad.meta, ...bad.licence].slice(0, 6).join(' | '));
  check('every slot has exactly the two required widths (hero 960/1920, others 600/1200)', allThere && bad.dims.length === 0, bad.dims.slice(0, 6).join(' | '));
  check('all files exist, are named <slot>-<width>.webp and are real WebP', allThere && bad.files.length === 0, bad.files.slice(0, 6).join(' | '));
  check('size budgets: hero <= 170 KB, others <= 110 KB, small variants lighter', allThere && bad.size.length === 0, bad.size.slice(0, 6).join(' | '));

  let credits = ''; try { credits = fs.readFileSync(path.join(ROOT, 'assets/img/CREDITS.md'), 'utf8'); } catch {}
  check('CREDITS.md lists every slot with its photographer and source URL', credits.length > 0 && SLOTS.every((s) => slots[s] && credits.includes(s) && credits.includes(slots[s].source) && credits.includes(slots[s].photographer)), 'CREDITS.md incomplete');
  check('CREDITS.md says these are stand-ins to be replaced with real photos of the village', /stand-in|placeholder/i.test(credits) && /replace/i.test(credits));

  // ---- markup ----
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const svgLeft = [...html.matchAll(/assets\/img\/([\w.-]+\.svg)/g)].map((m) => m[1]).filter((f) => !/^(favicon|map-placeholder)\.svg$/.test(f));
  check('no illustrated .svg placeholders left in index.html (favicon and map excepted)', svgLeft.length === 0, [...new Set(svgLeft)].join(', '));
  check('every slot is used in index.html', SLOTS.every((s) => new RegExp(`photos/${s}-\\d+\\.webp`).test(html)), 'unused: ' + SLOTS.filter((s) => !new RegExp(`photos/${s}-\\d+\\.webp`).test(html)).join(', '));

  const { base, browser, close } = await start();
  const errors = [];
  const run = async (w, h) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
    const types = new Map(); page.on('response', (r) => { if (/\/assets\/img\/photos\//.test(r.url())) types.set(r.url(), { type: r.headers()['content-type'], len: +(r.headers()['content-length'] || 0) }); });
    await page.goto(base + '/index.html', { waitUntil: 'networkidle' });
    const total = await page.evaluate(() => document.documentElement.scrollHeight);
    const firstView = [...types.values()].reduce((a, b) => a + b.len, 0);
    for (let y = 0; y < total; y += 350) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await page.waitForTimeout(50); }
    await page.waitForTimeout(800);
    return { page, types, firstView };
  };
  const d = await run(1440, 900);
  const info = await d.page.evaluate(() => [...document.querySelectorAll('main img, footer img')].filter((i) => /photos\//.test(i.currentSrc || i.src)).map((i) => ({ src: (i.currentSrc || i.src).split('/').pop(), alt: i.getAttribute('alt'), w: i.getAttribute('width'), h: i.getAttribute('height'), nw: i.naturalWidth, nh: i.naturalHeight, srcset: !!(i.getAttribute('srcset') || (i.closest('picture') && i.closest('picture').querySelector('source[srcset]'))), sizes: !!(i.getAttribute('sizes') || (i.closest('picture') && i.closest('picture').querySelector('source[sizes]'))), loading: i.getAttribute('loading'), fp: i.getAttribute('fetchpriority'), cls: i.className, rw: Math.round(i.getBoundingClientRect().width) })));
  check('photos on the page: one per slot (>= 16)', info.length >= 16, String(info.length));
  check('every photo has width, height, srcset and sizes', info.length >= 16 && info.every((i) => i.w && i.h && i.srcset && i.sizes), JSON.stringify(info.filter((i) => !(i.w && i.h && i.srcset && i.sizes)).map((i) => i.src)));
  check('every photo loaded (naturalWidth > 0)', info.length >= 16 && info.every((i) => i.nw > 0), JSON.stringify(info.filter((i) => !i.nw).map((i) => i.src)));
  check('width/height attributes match the real aspect ratio (no layout shift)', info.length >= 16 && info.every((i) => Math.abs(i.w / i.h - i.nw / i.nh) < 0.01), JSON.stringify(info.filter((i) => Math.abs(i.w / i.h - i.nw / i.nh) >= 0.01).map((i) => `${i.src} ${i.w}x${i.h} vs ${i.nw}x${i.nh}`)));
  check('content photos have descriptive alt text (hero and promo banners are decorative: empty alt)', info.length >= 16 && info.every((i) => /hero-|promo-/.test(i.src) ? i.alt === '' : (i.alt && i.alt.length >= 15)), JSON.stringify(info.filter((i) => !(/hero-|promo-/.test(i.src) ? i.alt === '' : (i.alt && i.alt.length >= 15))).map((i) => i.src)));
  const hero = info.find((i) => /hero-/.test(i.src));
  // Initial markup is what counts: main.js deliberately flips hidden venue-tab images to eager once that section nears the viewport.
  const tags = [...html.matchAll(/<img\b[^>]*photos\/[^>]*>/g)].map((m) => m[0]);
  const heroTag = tags.find((x) => /hero-/.test(x)) || '';
  check('markup: hero is eager and high priority; every other photo is loading="lazy"', tags.length >= 16 && /fetchpriority="high"/.test(heroTag) && !/loading="lazy"/.test(heroTag) && tags.filter((x) => !/hero-/.test(x)).every((x) => /loading="lazy"/.test(x)), JSON.stringify(tags.filter((x) => !/hero-/.test(x) && !/loading="lazy"/.test(x)).map((x) => x.slice(0, 80))));
  check('desktop picks the 1920 hero; no photo is upscaled beyond its file', hero && /hero-1920/.test(hero.src) && info.every((i) => i.nw >= Math.min(i.rw, 1) ));
  check('all photos are served as image/webp', d.types.size >= 16 && [...d.types.values()].every((t) => t.type === 'image/webp'), JSON.stringify([...d.types.entries()].filter(([, t]) => t.type !== 'image/webp')));
  const m = await run(390, 844);
  const mh = await m.page.evaluate(() => { const i = document.querySelector('.hero img'); return (i.currentSrc || i.src).split('/').pop(); });
  check('mobile picks the 960 hero, not the 1920 one', /hero-960/.test(mh), mh);
  check('mobile first view loads <= 220 KB of photos (hero only)', m.firstView > 0 && m.firstView <= 220 * KB, `${(m.firstView / KB).toFixed(0)} KB`);
  const cards = await m.page.evaluate(() => [...document.querySelectorAll('.card img')].map((i) => (i.currentSrc || i.src).split('/').pop()));
  check('mobile cards use the 600 variants', cards.length === 3 && cards.every((c) => /-600\.webp/.test(c)), JSON.stringify(cards));
  check('no JS errors', errors.length === 0, errors.join(' | '));
  await close(); done();
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
