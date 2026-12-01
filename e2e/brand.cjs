// Brand checks: the UI is black, white and neutral grey only. Photos keep their colour. Error/success states may be coloured.
const fs = require('fs'), path = require('path');
const { start, check, done } = require('./lib.cjs');
const ROOT = process.env.SITE_ROOT ? path.resolve(process.env.SITE_ROOT) : path.resolve(__dirname, '..');

const neutral = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b) <= 6;
const hexToRgb = (h) => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const parseRgb = (s) => { const m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?/.exec(s || ''); return m ? { rgb: [+m[1], +m[2], +m[3]], a: m[4] === undefined ? 1 : +m[4] } : null; };

(async () => {
  // ---------- 1. source files: no coloured literals outside the error/success allowlist ----------
  const tokens = fs.readFileSync(path.join(ROOT, 'assets/css/tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const allow = new Set([...tokens.matchAll(/--(?:danger|danger-tint|success|success-tint)\s*:\s*(#[0-9a-fA-F]{3,8})/g)].map((m) => m[1].toLowerCase()));
  const cssFiles = fs.readdirSync(path.join(ROOT, 'assets/css')).filter((f) => f.endsWith('.css') && f !== 'fonts.css');
  const offenders = [];
  for (const f of cssFiles) {
    const src = fs.readFileSync(path.join(ROOT, 'assets/css', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of src.matchAll(/#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g)) { const hex = '#' + m[1].toLowerCase(); if (!allow.has(hex) && !neutral(hexToRgb(hex))) offenders.push(`${f}: ${hex}`); }
    for (const m of src.matchAll(/%23([0-9a-fA-F]{6})/g)) { const hex = '#' + m[1].toLowerCase(); if (!neutral(hexToRgb(hex))) offenders.push(`${f}: data-uri ${hex}`); }
    for (const m of src.matchAll(/rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/g)) { const c = [+m[1], +m[2], +m[3]]; if (!neutral(c)) offenders.push(`${f}: ${m[0]})`); }
  }
  check('CSS contains no coloured literals (gold/green/cream gone; only danger/success tokens may be coloured)', offenders.length === 0, [...new Set(offenders)].slice(0, 8).join(' | '));
  check('tokens.css still defines the primary and secondary brand colours as black and white', /--black\s*:\s*#(000|000000)\b/i.test(tokens) && /--white\s*:\s*#(fff|ffffff)\b/i.test(tokens));

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const htmlHex = [...html.matchAll(/(?:fill|stroke|stop-color|content|style)\s*=\s*"[^"]*?(#[0-9a-fA-F]{6})\b/g)].map((m) => m[1]).filter((h) => !neutral(hexToRgb(h)));
  check('index.html has no coloured fill/stroke/style literals', htmlHex.length === 0, htmlHex.join(','));
  const theme = /<meta name="theme-color" content="(#[0-9a-fA-F]{3,6})"/.exec(html);
  check('theme-color is neutral (black)', !!theme && neutral(hexToRgb(theme[1])), theme && theme[1]);
  const fav = fs.readFileSync(path.join(ROOT, 'assets/img/favicon.svg'), 'utf8');
  check('favicon uses only black/white/grey', [...fav.matchAll(/#([0-9a-fA-F]{6})\b/g)].every((m) => neutral(hexToRgb(m[1]))) && !/rgb\(/.test(fav));

  const { base, browser, close } = await start();
  const errors = [];
  const mk = async (w, h) => { const p = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(base + '/index.html', { waitUntil: 'networkidle' }); await p.waitForTimeout(1700); return p; };

  // ---------- 2. logo is one currentColor symbol ----------
  const page = await mk(1440, 900);
  check('logo is a single <symbol id="logo-mark"> that uses currentColor (no hard-coded colours)', await page.evaluate(() => { const s = document.getElementById('logo-mark'); return !!s && !/#[0-9a-fA-F]{3,6}\b/.test(s.innerHTML) && /currentColor/.test(s.innerHTML) && document.querySelectorAll('.brand__mark use[href="#logo-mark"]').length >= 2; }));

  // ---------- 3. computed colours of every visible element are neutral, in every state ----------
  const scan = (pg) => pg.evaluate(() => {
    const neutralRgb = (r, g, b) => Math.max(r, g, b) - Math.min(r, g, b) <= 6;
    const props = ['color', 'backgroundColor', 'backgroundImage', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor', 'outlineColor', 'boxShadow', 'textDecorationColor'];
    const bad = [];
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('img, picture, video, canvas, [aria-invalid="true"], .field__error, noscript, script, style, template')) continue;
      if (el.tagName === 'IMG' || el.tagName === 'PICTURE' || el.tagName === 'SOURCE') continue;
      const cs = getComputedStyle(el);
      const names = [...props, ...(el instanceof SVGElement ? ['fill', 'stroke'] : [])];
      for (const p of names) {
        const v = cs[p]; if (!v || v === 'none') continue;
        for (const m of v.matchAll(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/g)) if (!neutralRgb(+m[1], +m[2], +m[3])) bad.push(`${el.tagName.toLowerCase()}.${(el.getAttribute('class') || '').split(' ')[0]} ${p}=${m[0]})`);
      }
    }
    return [...new Set(bad)].slice(0, 8);
  });
  let bad = await scan(page); check('desktop top of page: every element is black/white/grey', bad.length === 0, bad.join(' | '));
  await page.evaluate(() => window.scrollTo(0, 1400)); await page.waitForTimeout(700);
  bad = await scan(page); check('scrolled (solid header): every element is black/white/grey', bad.length === 0, bad.join(' | '));
  await page.locator('.btn--primary').first().hover(); await page.waitForTimeout(300);
  bad = await scan(page); check('hover state of the primary button is neutral', bad.length === 0, bad.join(' | '));
  await page.locator('#vt-events').scrollIntoViewIfNeeded(); await page.locator('#vt-events').click(); await page.waitForTimeout(700);
  bad = await scan(page); check('venue section (dark) and tab switch are neutral', bad.length === 0, bad.join(' | '));
  await page.locator('#booking').scrollIntoViewIfNeeded();
  await page.selectOption('#room-lease', '10'); await page.selectOption('#room-roomType', 'single'); await page.fill('#room-moveIn', '2031-02-01');
  await page.locator('form[data-kind="room"] button[type=submit]').click(); await page.waitForTimeout(800);
  bad = await scan(page); check('booking summary step is neutral', bad.length === 0, bad.join(' | '));

  // ---------- 4. primary actions stay visible: contrast of text on fill, in every context ----------
  const btn = (pg, sel) => pg.evaluate((s) => { const el = document.querySelector(s); if (!el) return null; const cs = getComputedStyle(el); return { fg: cs.color, bg: cs.backgroundColor, text: el.textContent.trim().slice(0, 24) }; }, sel);
  const verdict = (b) => { if (!b) return 'missing'; const f = parseRgb(b.fg), g = parseRgb(b.bg); if (!f || !g || g.a < 0.99) return `bg not opaque (${b.bg})`; const c = contrast(f.rgb, g.rgb); return c >= 4.5 ? true : `contrast ${c.toFixed(2)} (${b.fg} on ${b.bg})`; };
  const top = await mk(1440, 900);
  for (const [label, sel] of [['header CTA over the hero', '.site-header .btn--primary'], ['hero CTA', '.hero .btn--primary'], ['booking submit (white card)', '#booking .btn--primary'], ['promo CTA (on photo)', '.promo .btn--primary'], ['venue panel CTA (dark section)', '#vp-wedding .btn']]) {
    const v = verdict(await btn(top, sel)); check(`primary action readable: ${label}`, v === true, String(v));
  }
  await top.evaluate(() => window.scrollTo(0, 1500)); await top.waitForTimeout(700);
  { const v = verdict(await btn(top, '.site-header .btn--primary')); check('primary action readable: header CTA once scrolled (light header)', v === true, String(v)); }
  const mob = await mk(390, 844);
  { const v = verdict(await btn(mob, '.action-bar .btn--primary')); check('primary action readable: mobile action bar', v === true, String(v)); }
  await mob.locator('.site-header .menu-toggle').click(); await mob.waitForTimeout(1300);
  { const v = verdict(await btn(mob, '.drawer__contact .btn--primary')); check('primary action readable: mobile drawer (dark)', v === true, String(v)); }
  bad = await scan(mob); check('mobile drawer open: every element is black/white/grey', bad.length === 0, bad.join(' | '));

  // ---------- 5. keyboard focus ring is visible on light and dark surfaces ----------
  const ring = async (sel) => { await page.locator(sel).first().scrollIntoViewIfNeeded(); await page.keyboard.press('Shift'); return page.evaluate((s) => {
    const el = document.querySelector(s); el.focus({ focusVisible: true }); const cs = getComputedStyle(el);
    let bg = null, n = el; while (n && !bg) { const c = getComputedStyle(n).backgroundColor; const m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?/.exec(c); if (m && (m[4] === undefined || +m[4] > 0.9)) bg = [+m[1], +m[2], +m[3]]; n = n.parentElement; }
    return { fv: el.matches(':focus-visible'), ow: parseFloat(cs.outlineWidth), os: cs.outlineStyle, oc: cs.outlineColor, shadow: cs.boxShadow, bg };
  }, sel); };
  for (const [label, sel] of [['light surface (contact link)', '.contact__list a'], ['dark section (venue tab)', '.venue-tab[aria-selected="true"]'], ['dark footer link', '.site-footer a']]) {
    await page.waitForTimeout(100); const r = await ring(sel);
    const rings = []; const o = parseRgb(r.oc); if (r.os !== 'none' && r.ow >= 2 && o) rings.push(o.rgb);
    for (const m of (r.shadow || '').matchAll(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)[^)]*\)\s+0px\s+0px\s+0px\s+([\d.]+)px/g)) if (+m[4] >= 2) rings.push([+m[1], +m[2], +m[3]]);
    const ok = r.fv && r.bg && rings.length > 0 && Math.max(...rings.map((c) => contrast(c, r.bg))) >= 3;
    check(`focus ring visible (>= 2px, >= 3:1) on ${label}`, ok, JSON.stringify(r));
  }
  check('no JS errors', errors.length === 0, errors.join(' | '));
  await close(); done();
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
