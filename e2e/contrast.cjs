// Pixel-level contrast of white text over photos. axe cannot compute text over images, so this renders the page with the
// text hidden, photographs what is behind each text box, and computes the contrast of the real text colour against those pixels.
// A box passes when the 5th-percentile (worst 5% of pixels ignored) contrast clears WCAG AA: 4.5:1, or 3:1 for large text.
const { start, check, done } = require('./lib.cjs');
const VIEWPORTS = [[1440, 900], [1280, 720], [1024, 768], [768, 1024], [390, 844], [360, 640]];
const HERO = [['.hero__kicker', 4.5], ['.hero__title', 3], ['.hero__tagline', 4.5]];
const HEADER = [['.brand__name', 4.5], ['.brand__tag', 4.5]];
const PROMO = [['.eyebrow', 4.5], ['h3', 3], ['p', 4.5]];

(async () => {
  const { base, browser, close } = await start();
  const measure = async (page, targets) => {
    // 1. record real colours, 2. hide text, 3. photograph, 4. sample pixels behind every text box
    const info = await page.evaluate((t) => t.map(([sel, min, scope]) => [...(scope ? document.querySelector(scope) : document).querySelectorAll(sel)].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map((el) => {
      const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); let op = 1; for (let n = el; n && n !== document.documentElement; n = n.parentElement) op *= parseFloat(getComputedStyle(n).opacity);
      const m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/.exec(cs.color);
      return { sel: sel + (scope ? ` in ${scope}` : ''), min, rect: [r.left, r.top, r.width, r.height], fg: [+m[1], +m[2], +m[3]], op };
    })).flat(), targets);
    await page.addStyleTag({ content: '*{color:transparent!important;text-shadow:none!important;-webkit-text-fill-color:transparent!important}' });
    await page.waitForTimeout(150);
    const png = (await page.screenshot()).toString('base64');
    await page.reload({ waitUntil: 'networkidle' }); // restore the page for the next measurement
    return page.evaluate(async ([b64, items]) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
      const L = (r, gg, b) => 0.2126 * lin(r) + 0.7152 * lin(gg) + 0.0722 * lin(b);
      return items.map((it) => {
        const [x, y, w, h] = it.rect.map(Math.round); const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(img.width, x + w), y1 = Math.min(img.height, y + h);
        if (x1 <= x0 || y1 <= y0) return { ...it, ratio: null };
        const d = g.getImageData(x0, y0, x1 - x0, y1 - y0).data; const cs = [];
        for (let i = 0; i < d.length; i += 4) { // blend the text colour (with its opacity) over this pixel, then compare
          const bg = [d[i], d[i + 1], d[i + 2]]; const fg = it.fg.map((c, k) => c * it.op + bg[k] * (1 - it.op));
          const a = L(...fg), b = L(...bg); cs.push((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
        }
        cs.sort((p, q) => p - q); return { sel: it.sel, min: it.min, ratio: cs[Math.floor(cs.length * 0.05)] };
      });
    }, [png, info]);
  };

  for (const [w, h] of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' }); // reduced motion = no animation, no hidden reveals
    const page = await ctx.newPage();
    await page.goto(base + '/index.html', { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
    const nav = w >= 1024 ? [['.primary-nav a', 4.5]] : [['.menu-toggle', 3]];
    const rows = await measure(page, [...HERO.map(([s, m]) => [s, m]), ...HEADER, ...nav].map(([s, m]) => [s, m]));
    const bad = rows.filter((r) => r.ratio !== null && r.ratio < r.min);
    check(`${w}x${h}: hero text and header over the hero photo meet WCAG AA`, rows.length >= 5 && bad.length === 0, bad.map((r) => `${r.sel} ${r.ratio.toFixed(2)} < ${r.min}`).join(' | ') || `only ${rows.length} boxes measured`);
    if (w === 1440 || w === 390 || w === 768) { // promo copy sits on photos too
      for (const [i] of [[0], [1]]) {
        await page.evaluate((k) => document.querySelectorAll('.promo')[k].scrollIntoView({ block: 'center' }), i); await page.waitForTimeout(500);
        const pr = await measure(page, PROMO.map(([s, m]) => [s, m, `.promo:nth-of-type(${i + 1}) .promo__body`]));
        const pb = pr.filter((r) => r.ratio !== null && r.ratio < r.min);
        check(`${w}x${h}: promo ${i + 1} copy over its photo meets WCAG AA`, pr.length >= 3 && pb.length === 0, pb.map((r) => `${r.sel} ${r.ratio.toFixed(2)} < ${r.min}`).join(' | ') || `only ${pr.length} boxes measured`);
        await page.evaluate(() => window.scrollTo(0, 0));
      }
    }
    await ctx.close();
  }
  await close(); done();
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
